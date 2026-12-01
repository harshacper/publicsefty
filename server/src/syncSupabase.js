import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { supabase, isSupabaseConfigured } from './config/supabase.js';
import { initialPoliceStations } from './utils/seedData.js';

dotenv.config();

const runSync = async () => {
  console.log('=======================================================');
  console.log('🔗 SUPABASE DATA SYNCHRONIZATION UTILITY');
  console.log('=======================================================');

  if (!isSupabaseConfigured || !supabase) {
    console.error('❌ Supabase is not configured. Check SUPABASE_URL and keys in server/.env');
    process.exit(1);
  }

  try {
    console.log(`Connecting to: ${process.env.SUPABASE_URL}...`);

    // 1. Check or Seed Police Stations
    console.log('[1/3] Syncing Police Stations into Supabase...');
    for (const st of initialPoliceStations) {
      const row = {
        station_name: st.stationName,
        station_code: st.stationCode,
        address: st.address,
        city: st.city,
        state: st.state,
        pin_code: st.pinCode,
        latitude: st.latitude,
        longitude: st.longitude,
        contact_number: st.contactNumber,
        email: st.email || '',
        jurisdiction: st.jurisdiction,
        is_active: true,
      };

      const { error } = await supabase
        .from('police_stations')
        .upsert(row, { onConflict: 'station_code' });

      if (error) {
        console.warn(`  ⚠️ Failed station ${st.stationCode}:`, error.message);
      } else {
        console.log(`  ✅ Station ready: ${st.stationCode} (${st.stationName})`);
      }
    }

    // 2. Check Administrator in Supabase
    console.log('[2/3] Checking Admin Account in Supabase...');
    const adminEmail = (process.env.INITIAL_ADMIN_EMAIL || 'harsha@policeportal.gov.in').toLowerCase();
    const adminPassword = process.env.INITIAL_ADMIN_PASSWORD || 'harsha@123';

    const { data: existingAdmin, error: adminQueryErr } = await supabase
      .from('users')
      .select('*')
      .eq('email', adminEmail)
      .maybeSingle();

    if (!existingAdmin) {
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(adminPassword, salt);

      const { data: newAdmin, error: insertAdminErr } = await supabase
        .from('users')
        .insert({
          id: 'a0000000-0000-0000-0000-000000000001',
          full_name: 'Administrator Harsha',
          email: adminEmail,
          phone: '+91 98765 43210',
          password_hash: passwordHash,
          address: 'Central Police Command, Police Headquarters',
          city: 'Bengaluru',
          state: 'Karnataka',
          pin_code: '560001',
          role: 'admin',
          must_change_password: false,
        })
        .select()
        .single();

      if (insertAdminErr) {
        console.error('  ❌ Failed to insert admin:', insertAdminErr.message);
      } else {
        console.log(`  ✅ Admin created: ${adminEmail} (id: ${newAdmin.id})`);
      }
    } else {
      console.log(`  ℹ️  Admin already present: ${existingAdmin.email} (id: ${existingAdmin.id})`);
    }

    // 3. Check Citizen Demo Account
    console.log('[3/3] Checking Sample Citizen in Supabase...');
    const citizenEmail = 'citizen@example.com';
    const { data: existingCitizen } = await supabase
      .from('users')
      .select('*')
      .eq('email', citizenEmail)
      .maybeSingle();

    if (!existingCitizen) {
      const salt = await bcrypt.genSalt(10);
      const citizenHash = await bcrypt.hash('citizen@123', salt);

      const { data: newCitizen, error: insertCitErr } = await supabase
        .from('users')
        .insert({
          full_name: 'Rahul Sharma',
          email: citizenEmail,
          phone: '+91 91234 56789',
          password_hash: citizenHash,
          address: 'Flat 402, Green Glen Layout, Bellandur',
          city: 'Bengaluru',
          state: 'Karnataka',
          pin_code: '560103',
          role: 'citizen',
          must_change_password: false,
        })
        .select()
        .single();

      if (insertCitErr) {
        console.warn('  ⚠️ Could not insert sample citizen:', insertCitErr.message);
      } else {
        console.log(`  ✅ Sample citizen created: ${citizenEmail} (id: ${newCitizen.id})`);
      }
    } else {
      console.log(`  ℹ️  Sample citizen already present: ${existingCitizen.email}`);
    }

    console.log('=======================================================');
    console.log('🎉 Supabase synchronization completed successfully!');
    console.log('=======================================================');
    process.exit(0);
  } catch (err) {
    console.error('❌ Supabase sync failed:', err);
    process.exit(1);
  }
};

runSync();
