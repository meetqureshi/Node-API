const { pool, sql } = require("../config/db");
const { comparePassword } = require("../utils/crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

exports.getlogin = async (req, res, next) => {
    try {
        debugger
        const { username, password } = req.body;

        if (!username || !password)
            return res.status(400).json({ message: "Username and password required" });

        const db = await pool;

        const result = await db.request()
            .input("username", sql.VarChar, username)
            .query("SELECT S1,S2,S3 FROM USR WHERE S1=@username");

        if (result.recordset.length === 0)
            return res.status(401).json({ message: "Invalid credentials" });

        const user = result.recordset[0];

        const match = await comparePassword(password, user.S3);
        if (!match)
            return res.status(401).json({ message: "Invalid credentials" });

        const token = jwt.sign(
            { username: user.S1, name: user.S2 },
            process.env.JWT_SECRET,
            { expiresIn: "8h" }
        );

        res.json({
            success: true,
            token,
            user: {
                username: user.S1,
                name: user.S2
            }
        });

    } catch (err) {
        next(err);
    }
};

exports.signup = async (req, res, next) => {
  const db = await pool;
  const users = req.body;

  if (!Array.isArray(users) || users.length === 0) {
    return res.status(400).json({ message: "Users array is required" });
  }

  const transaction = new sql.Transaction(db);

  try {
    await transaction.begin();

    // 1️⃣ Check for existing usernames
    const requestCheck = new sql.Request(transaction);
    const usernames = users.map(u => u.username);
    const placeholders = usernames.map((_, i) => `@username${i}`).join(", ");

    usernames.forEach((u, i) => {
      requestCheck.input(`username${i}`, sql.VarChar, u);
    });

    const existingResult = await requestCheck.query(
      `SELECT S1 FROM USR WHERE S1 IN (${placeholders})`
    );

    if (existingResult.recordset.length > 0) {
      await transaction.rollback();
      const dupNames = existingResult.recordset.map(r => r.S1);
      return res.status(409).json({ message: `User(s) already exist: ${dupNames.join(", ")}` });
    }

    // 2️⃣ Get current MAX(N100)
    const maxResult = await new sql.Request(transaction).query("SELECT MAX(N100) AS maxN100 FROM USR");
    let nextN100 = maxResult.recordset[0].maxN100 ? parseInt(maxResult.recordset[0].maxN100) + 1 : 1;

    // 3️⃣ Prepare bulk insert
    const valuesPlaceholders = [];
    const requestInsert = new sql.Request(transaction);

    for (let i = 0; i < users.length; i++) {
      const { username, password, name } = users[i];

      if (!username || !password || !name) {
        throw new Error("Each user must have username, password, and name");
      }

      // ✅ Hash password correctly
      const hashedPassword = bcrypt.hashSync(password, 10);

      // Unique parameter names
      valuesPlaceholders.push(`(@username${i}, @name${i}, @password${i}, @N100${i})`);

      requestInsert
        .input(`username${i}`, sql.VarChar, username)
        .input(`name${i}`, sql.VarChar, name)
        .input(`password${i}`, sql.VarChar, hashedPassword)
        .input(`N100${i}`, sql.Int, nextN100);

      nextN100++;
    }

    // 4️⃣ Execute bulk insert
    const insertQuery = `
      INSERT INTO USR (S1, S2, S3, N100)
      VALUES ${valuesPlaceholders.join(", ")}
    `;
    await requestInsert.query(insertQuery);

    await transaction.commit();

    // 5️⃣ Generate JWT tokens
    // const tokens = users.map(u => ({
    //   username: u.username,
    //   token: jwt.sign({ username: u.username, name: u.name }, process.env.JWT_SECRET, { expiresIn: "8h" })
    // }));

    res.status(201).json({
      success: true,
      message: `${users.length} user(s) created successfully`,
      //tokens
    });

  } catch (err) {
    await transaction.rollback();
    console.error(err);
    res.status(500).json({ message: "Server Error", error: err.message });
  }
};