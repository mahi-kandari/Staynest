import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { initializeDatabase, pool } from '../config/db.js';
import { uploadRemoteImage } from '../services/imageStorage.js';

const demoHost = {
  name: 'Staynest Demo Host',
  email: 'host@example.com',
  password: 'password123',
};
const demoGuest = {
  name: 'Staynest Demo Guest',
  email: 'guest@example.com',
  password: 'password123',
};
const demoPhotos = [
  'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=1200',
  'https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?w=1200',
  'https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?w=1200',
];

const ensureDemoUser = async ({ name, email, password }, role) => {
  const { rows: existing } = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  if (existing[0]) return existing[0].id;
  const id = randomUUID();
  const passwordHash = await bcrypt.hash(password, 10);
  const avatar = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`;
  await pool.query(
    `INSERT INTO users (id, name, email, password, avatar, role)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [id, name, email, passwordHash, avatar, role]
  );
  return id;
};

const seed = async () => {
  await initializeDatabase();
  const hostId = await ensureDemoUser(demoHost, 'host');
  await ensureDemoUser(demoGuest, 'guest');
  const { rows: existing } = await pool.query("SELECT id FROM listings WHERE title = 'Staynest Demo Garden Villa'");
  if (!existing[0]) {
    const images = await Promise.all(
      demoPhotos.map((url, index) => uploadRemoteImage(url, `demo-garden-villa-${index + 1}`))
    );
    await pool.query(
      `INSERT INTO listings (
        id, title, description, category, property_type, city, state, country,
        price, cleaning_fee, service_fee, guests, bedrooms, beds, bathrooms,
        amenities, images, host_id
      ) VALUES ($1,$2,$3,'Villas','Villa','Jaipur','Rajasthan','India',
        2400,200,300,4,2,2,2,$4::jsonb,$5::jsonb,$6)`,
      [
        randomUUID(),
        'Staynest Demo Garden Villa',
        'A peaceful villa with a garden, high-speed Wi-Fi, a dedicated workspace and an equipped kitchen.',
        JSON.stringify(['Wifi', 'Dedicated workspace', 'Kitchen', 'Free parking', 'Garden']),
        JSON.stringify(images),
        hostId,
      ]
    );
  }
  console.log('PostgreSQL demo data is ready.');
};

seed()
  .catch((error) => {
    console.error('Database seeding failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
