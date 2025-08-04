const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
require('dotenv').config();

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

// ------------------------------------------------------------------district ----------------------------------------------

app.get('/', (req,res) =>{
 res.send("test")
})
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

app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
