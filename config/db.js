const sql = require("mssql");
require("dotenv").config();

const config = {
     user: process.env.DB_USER,
    password: process.env.DB_PASS,
    server: process.env.DB_SERVER,
    database: process.env.DB_NAME,
    options: {
         encrypt: true,
         trustServerCertificate: true,
         trustedconnection: true,
         enableArithAbort : true, 
         instancename :'SQLEXPRESS'
    },
    port : parseInt(process.env.DB_PORT),
    pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000
    }
};

const pool = new sql.ConnectionPool(config)
    .connect()
    .then(pool => {
        console.log("MSSQL Connected");
        return pool;
    })
    .catch(err => console.log("DB Connection Failed:", err));

module.exports = { sql, pool };
