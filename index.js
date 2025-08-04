const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const QueryStream = require('pg-query-stream');
const JSONStream = require('JSONStream');
require('dotenv').config();
const authenticateToken = require('./auth');


const app = express();
const port = 3000;
app.use(cors());


const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});
app.use(express.json()); // ✅ This must be here


// registration =======================================================================================================
app.post('/register', async (req, res) => {
  // console.log(req);
  
  const { username, password } = req.body;

  try {
    // Check if user already exists
    const userCheck = await pool.query('SELECT * FROM api_users WHERE username = $1', [username]);
    if (userCheck.rows.length > 0) {
      return res.status(400).json({ message: 'Username already exists' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Insert new user
    await pool.query('INSERT INTO api_users  (username, password) VALUES ($1, $2)', [username, hashedPassword]);

    res.status(201).json({ message: 'User registered successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).send('Server error');
  }
});
//end registration =======================================================================================================
// login==================================================================================================================
app.post('/login', async (req, res) => {
  const { username, password } = req.body;

  try {
    const user = await pool.query('SELECT * FROM api_users WHERE username = $1', [username]);

    if (user.rows.length === 0) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const validPassword = await bcrypt.compare(password, user.rows[0].password);
    if (!validPassword) {
      return res.status(400).json({ message: 'Invalid credentials' });
    }

    const token = jwt.sign({ userId: user.rows[0].id }, process.env.JWT_SECRET, { expiresIn: '1h' });
    res.json({ token });
  } catch (err) {
    console.error(err);
    res.status(500).send('Server error');
  }
});
 
//end login==================================================================================================================
// 

// share to gatishakti===================================================================================================
app.get('/wetland2018', authenticateToken, async (req, res) => {
   const client = await pool.connect(); // <-- ✅ define client
  try {
    // const result = await pool.query(`
    //  SELECT gid, ST_AsGeoJSON(geom)::json AS geometry
        // FROM uprsac_09xxxx_upwetlands_28062023
    //   SELECT * FROM uprsac_09xxxx_upwetlands_28062023;
    // `);
    // res.json(result.rows);

    // SELECT gid, ST_AsGeoJSON(geom)::json AS geometry
      const sql = new QueryStream(`
        
       SELECT * FROM uprsac_09xxxx_upwetlands_28062023;
      `);
      const stream = client.query(sql);

      res.setHeader('Content-Type', 'application/json');

      stream.pipe(JSONStream.stringify()).pipe(res);

      stream.on('end', () => client.release());
      } catch (err) {
        console.error('Error fetching geometry data:', err);
        res.status(500).json({ error: 'Internal Server Error' });
      }
    });
app.get('/wetland2010', authenticateToken, async (req, res) => {
   const client = await pool.connect(); // <-- ✅ define client
  try {
    // const result = await pool.query(`
    //   SELECT * FROM uprsac_09xxxx_upwetlands_28062023;
    // `);
    // res.json(result.rows);
      const sql = new QueryStream(`
        SELECT *
        FROM uprsac_09xxxx_wetlandxxx_21032018
      `);
      const stream = client.query(sql);

      res.setHeader('Content-Type', 'application/json');

      stream.pipe(JSONStream.stringify()).pipe(res);

      stream.on('end', () => client.release());
      } catch (err) {
        console.error('Error fetching geometry data:', err);
        res.status(500).json({ error: 'Internal Server Error' });
      }
    });

app.get('/brickkiln', authenticateToken, async (req, res) => {
   const client = await pool.connect(); // <-- ✅ define client
  try {
    // const result = await pool.query(`
    //   SELECT * FROM uprsac_09xxxx_upwetlands_28062023;
    // `);
    // res.json(result.rows);
      const sql = new QueryStream(`
        SELECT * FROM gorakhpur_brick_kiln;
      `);
      const stream = client.query(sql);

      res.setHeader('Content-Type', 'application/json');

      stream.pipe(JSONStream.stringify()).pipe(res);

      stream.on('end', () => client.release());
      } catch (err) {
        console.error('Error fetching geometry data:', err);
        res.status(500).json({ error: 'Internal Server Error' });
      }
    });
// end share to gatishakti===================================================================================================
// ------------------------------------------------------------------district ----------------------------------------------

app.get('/districts', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT gid, dtname FROM uprsac_09xxxx_districtxx_xxxx2023 ORDER BY dtname;
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching districts', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ------------------------------------------------------------------district ----------------------------------------------
//for gdbd -----------------------------------------------------------------------------------------
app.get('/analysis', async (req, res) => {
  const { districtId, layer } = req.query;

  if (!districtId || !layer) {
    return res.status(400).json({ error: 'districtId and layer are required' });
  }
  console.log(layer);
  
  // Layer name dynamic – make sure it's safe
  const validLayers = ['cartosat1_bounding_box', 'cartosat2_bounding_box', 'world_view_data',
        'Quick_BIRD_DATA_combined_excel_with_appended_data', 'Ikonos1_with_metadata'
  ]; // allowed table names
  if (!validLayers.includes(layer)) {
    return res.status(400).json({ error: 'Invalid layer name' });
  }

  const fullyInsideQuery = `
    SELECT jsonb_build_object( 'type', 'FeatureCollection', 'features', jsonb_agg(ST_AsGeoJSON(p.*)::jsonb) ) AS geojson, COUNT(*) AS count
    FROM public."${layer}" p
    JOIN uprsac_09xxxx_districtxx_xxxx2023 d ON d.gid = $1  WHERE ST_Contains(d.geom, p.geom);
  `;
console.log(fullyInsideQuery);

  const partiallyInsideQuery = `
    SELECT jsonb_build_object(  'type', 'FeatureCollection',  'features', jsonb_agg(ST_AsGeoJSON(p.*)::jsonb) ) AS geojson, COUNT(*) AS count
    FROM public."${layer}" p
    JOIN uprsac_09xxxx_districtxx_xxxx2023 d ON d.gid = $1  WHERE ST_Intersects(d.geom, p.geom)   AND NOT ST_Contains(d.geom, p.geom);
  `;

  try {
    const fullyInside = await pool.query(fullyInsideQuery, [districtId]);
    const partiallyInside = await pool.query(partiallyInsideQuery, [districtId]);

    res.json({
      fullyInsideCount: fullyInside.rows[0].count,
      partiallyInsideCount: partiallyInside.rows[0].count,
      fullyInsidePolygons: fullyInside.rows[0].geojson,
      partiallyInsidePolygons: partiallyInside.rows[0].geojson
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});
//for gdbd -----------------------------------------------------------------------------------------

app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
