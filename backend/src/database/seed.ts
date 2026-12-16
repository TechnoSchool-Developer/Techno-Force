import bcrypt from 'bcrypt';
import { query, pool } from './db';

async function seed() {
  console.log('[Seed] Initializing seed data for Techno Sales...');

  try {
    const passwordHash = await bcrypt.hash('TechnoPass2026!', 10);

    // 1. Create Senior Management Admin Account
    const adminRes = await query(
      `INSERT INTO users (employee_code, full_name, phone_number, email, password_hash, role)
       VALUES ('ADM-001', 'Operations Management Admin', '9876543210', 'admin@technoschool.com', $1, 'ADMIN')
       ON CONFLICT (employee_code) DO UPDATE SET full_name = EXCLUDED.full_name
       RETURNING id, full_name, employee_code`,
      [passwordHash]
    );
    console.log('[Seed] Admin account created:', adminRes.rows[0]);

    // 2. Create Area Sales Manager Account
    const managerRes = await query(
      `INSERT INTO users (employee_code, full_name, phone_number, email, password_hash, role)
       VALUES ('MGR-101', 'Regional Sales Manager', '9876543211', 'manager@technoschool.com', $1, 'MANAGER')
       ON CONFLICT (employee_code) DO UPDATE SET full_name = EXCLUDED.full_name
       RETURNING id, full_name, employee_code`,
      [passwordHash]
    );
    const managerId = managerRes.rows[0].id;
    console.log('[Seed] Manager account created:', managerRes.rows[0]);

    // 3. Create Sample Field Sales Representative Account
    const repRes = await query(
      `INSERT INTO users (employee_code, full_name, phone_number, email, password_hash, role, assigned_manager_id)
       VALUES ('EMP-104', 'Alex Kumar', '9876543212', 'alex.sales@technoschool.com', $1, 'SALES_REP', $2)
       ON CONFLICT (employee_code) DO UPDATE SET full_name = EXCLUDED.full_name
       RETURNING id, full_name, employee_code`,
      [passwordHash, managerId]
    );
    const repId = repRes.rows[0].id;
    console.log('[Seed] Sales Rep account created:', repRes.rows[0]);

    // 4. Register Representative's Bike & Car
    await query(
      `INSERT INTO vehicles (user_id, vehicle_type, registration_number, make_model, per_km_rate, is_default)
       VALUES ($1, 'BIKE', 'TN-09-CB-4412', 'Honda Shine 125', 3.50, TRUE),
              ($1, 'CAR', 'TN-09-AX-9910', 'Maruti Swift VXi', 8.00, FALSE)
       ON CONFLICT DO NOTHING`,
      [repId]
    );
    console.log('[Seed] Sample vehicles registered for rep.');

    // 5. Seed Sample Schools
    await query(
      `INSERT INTO schools (school_name, contact_person, contact_phone, address, city, geom, assigned_sales_rep_id, status, annual_contract_value)
       VALUES 
       ('St. Joseph Higher Secondary School', 'Fr. Thomas (Principal)', '9840123456', 'No. 12, Church Road', 'Chennai', ST_SetSRID(ST_MakePoint(80.2500, 13.0600), 4326), $1, 'CONTRACTED', 120000.00),
       ('Green Valley International School', 'Mrs. Rekha (Admin Head)', '9840654321', 'Anna Nagar West', 'Chennai', ST_SetSRID(ST_MakePoint(80.2100, 13.0850), 4326), $1, 'RENEWAL_DUE', 180000.00),
       ('Oxford Public Matriculation School', 'Mr. David (Director)', '9840987654', 'Tambaram Main Rd', 'Chennai', ST_SetSRID(ST_MakePoint(80.1200, 12.9200), 4326), $1, 'PROSPECT', 95000.00)
       ON CONFLICT DO NOTHING`,
      [repId]
    );
    console.log('[Seed] Sample prospective schools seeded.');

    console.log('[Seed] ✅ Database seeding completed successfully.');
  } catch (err) {
    console.error('[Seed] Error during seeding:', err);
  } finally {
    await pool.end();
  }
}

seed();
