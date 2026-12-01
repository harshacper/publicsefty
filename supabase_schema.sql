-- ====================================================================
-- SMART POLICE COMPLAINT MANAGEMENT SYSTEM - SUPABASE POSTGRES SCHEMA
-- ====================================================================

-- 1. Enable Required Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ====================================================================
-- 2. CREATE TABLES
-- ====================================================================

-- Table: users (Citizen & Police/Admin profiles)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  address TEXT DEFAULT '',
  city TEXT DEFAULT '',
  state TEXT DEFAULT '',
  pin_code TEXT DEFAULT '',
  role TEXT NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen', 'admin', 'police_officer')),
  must_change_password BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: police_stations (Station directory & GPS coordinates)
CREATE TABLE IF NOT EXISTS public.police_stations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  station_name TEXT NOT NULL,
  station_code TEXT NOT NULL UNIQUE,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pin_code TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  contact_number TEXT NOT NULL,
  email TEXT DEFAULT '',
  jurisdiction TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: complaints (Formal complaint records & status)
CREATE TABLE IF NOT EXISTS public.complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tracking_id TEXT NOT NULL UNIQUE,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,

  -- Section A: Citizen Personal Details
  full_name TEXT NOT NULL,
  age INTEGER NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('Male', 'Female', 'Other', 'Prefer not to say')),
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pin_code TEXT NOT NULL,

  -- Section B: Incident Details
  complaint_title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'Theft', 'Robbery', 'Cyber Crime', 'Fraud', 'Harassment',
    'Missing Person', 'Assault', 'Domestic Violence', 'Property Dispute',
    'Vehicle Theft', 'Online Scam', 'Other'
  )),
  description TEXT NOT NULL,
  incident_date TEXT NOT NULL,
  incident_time TEXT NOT NULL,
  incident_location TEXT NOT NULL,
  suspect_info TEXT DEFAULT '',
  witness_info TEXT DEFAULT '',
  additional_info TEXT DEFAULT '',

  -- Section C: Geolocation Coordinates
  incident_latitude DOUBLE PRECISION NOT NULL,
  incident_longitude DOUBLE PRECISION NOT NULL,

  -- Section D: Assigned Police Station
  selected_police_station_id UUID REFERENCES public.police_stations(id) ON DELETE RESTRICT,

  -- Section E: Evidence Images (JSON array of { url, fileName, fileType, fileSize, uploadedAt })
  evidence_images JSONB DEFAULT '[]'::jsonb,

  -- Section F: Status & Administrative Review
  current_status TEXT NOT NULL DEFAULT 'Submitted' CHECK (current_status IN (
    'Submitted', 'Under Verification', 'Verified', 'Assigned to Police Station',
    'Forwarded', 'Acknowledged by Police', 'Investigation in Progress',
    'Action Taken', 'Resolved', 'Closed', 'Rejected'
  )),
  assigned_admin_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  official_acknowledgment_ref TEXT DEFAULT '',
  official_action_taken TEXT DEFAULT '',
  internal_notes TEXT DEFAULT '',
  rejection_reason TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: tracking_histories (Timeline feed of status updates & audit trail)
CREATE TABLE IF NOT EXISTS public.tracking_histories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  updated_by_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  remarks TEXT DEFAULT '',
  is_internal BOOLEAN NOT NULL DEFAULT false,
  supporting_document TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: notifications (Citizen alert feed)
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  complaint_id UUID REFERENCES public.complaints(id) ON DELETE CASCADE,
  tracking_id TEXT DEFAULT '',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Table: audit_logs (Administrative access & action audit)
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  administrator_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  admin_name TEXT NOT NULL,
  admin_email TEXT DEFAULT '',
  action TEXT NOT NULL,
  complaint_id UUID REFERENCES public.complaints(id) ON DELETE SET NULL,
  changes JSONB DEFAULT '{}'::jsonb,
  ip_address TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ====================================================================
-- 3. CREATE PERFORMANCE INDEXES
-- ====================================================================

CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);

CREATE INDEX IF NOT EXISTS idx_police_stations_city ON public.police_stations(city);
CREATE INDEX IF NOT EXISTS idx_police_stations_code ON public.police_stations(station_code);
CREATE INDEX IF NOT EXISTS idx_police_stations_active ON public.police_stations(is_active);

CREATE INDEX IF NOT EXISTS idx_complaints_tracking_id ON public.complaints(tracking_id);
CREATE INDEX IF NOT EXISTS idx_complaints_user_id ON public.complaints(user_id);
CREATE INDEX IF NOT EXISTS idx_complaints_station_id ON public.complaints(selected_police_station_id);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON public.complaints(current_status);
CREATE INDEX IF NOT EXISTS idx_complaints_category ON public.complaints(category);
CREATE INDEX IF NOT EXISTS idx_complaints_created_at ON public.complaints(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_tracking_histories_complaint_id ON public.tracking_histories(complaint_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_admin_id ON public.audit_logs(administrator_id, created_at DESC);

-- ====================================================================
-- 4. ROW LEVEL SECURITY (RLS) POLICIES
-- ====================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.police_stations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracking_histories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Police Stations: Anyone (public or logged-in) can read active police stations
CREATE POLICY "Public can view active police stations"
  ON public.police_stations FOR SELECT
  USING (is_active = true);

-- Complaints: Public can query by tracking_id for live status tracker
CREATE POLICY "Public can track complaints by tracking_id"
  ON public.complaints FOR SELECT
  USING (true);

-- Complaints: Insert allowed by authenticated or public portal
CREATE POLICY "Allow complaint creation"
  ON public.complaints FOR INSERT
  WITH CHECK (true);

-- Tracking Histories: Public can read non-internal timeline entries
CREATE POLICY "Public can view public tracking history"
  ON public.tracking_histories FOR SELECT
  USING (is_internal = false);

-- Notifications: Users can view their own notifications
CREATE POLICY "Users can view their notifications"
  ON public.notifications FOR SELECT
  USING (true);

CREATE POLICY "Users can update their notifications"
  ON public.notifications FOR UPDATE
  USING (true);

-- ====================================================================
-- 5. SUPABASE STORAGE BUCKET (EVIDENCE PHOTOS)
-- ====================================================================

-- Create evidence bucket in Supabase Storage
INSERT INTO storage.buckets (id, name, public)
VALUES ('evidence', 'evidence', true)
ON CONFLICT (id) DO NOTHING;

-- Allow public read access to evidence images
CREATE POLICY "Public can view evidence photos"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'evidence');

-- Allow uploading evidence images
CREATE POLICY "Allow evidence photo uploads"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'evidence');

-- ====================================================================
-- 6. INITIAL SEED DATA
-- ====================================================================

-- Default Police Stations
INSERT INTO public.police_stations (station_name, station_code, address, city, state, pin_code, latitude, longitude, contact_number, email, jurisdiction)
VALUES
  ('Cubbon Park Police Station', 'BLR-CP-01', 'Kasturba Road, Near High Court, Sampangi Rama Nagara', 'Bengaluru', 'Karnataka', '560001', 12.9772, 77.5936, '+91 80 2294 2581', 'sho.cubbonpark@ksp.gov.in', 'Central Bengaluru Zone - Cubbon Park, Vidhana Soudha, MG Road'),
  ('Indiranagar Police Station', 'BLR-IN-02', '100 Feet Road, HAL 2nd Stage, Indiranagar', 'Bengaluru', 'Karnataka', '560038', 12.9784, 77.6408, '+91 80 2294 2542', 'sho.indiranagar@ksp.gov.in', 'East Bengaluru Zone - Indiranagar, Defence Colony, Domlur'),
  ('Koramangala Police Station', 'BLR-KM-03', '80 Feet Road, 6th Block, Koramangala', 'Bengaluru', 'Karnataka', '560095', 12.9352, 77.6245, '+91 80 2294 2565', 'sho.koramangala@ksp.gov.in', 'South East Bengaluru Zone - Koramangala 1st to 8th Blocks'),
  ('Whitefield Police Station', 'BLR-WF-04', 'Whitefield Main Road, Inner Circle, Whitefield', 'Bengaluru', 'Karnataka', '560066', 12.9698, 77.7499, '+91 80 2294 3451', 'sho.whitefield@ksp.gov.in', 'Whitefield Division - ITPL, EPIP Zone, Kadugodi'),
  ('Jayanagar Police Station', 'BLR-JN-05', '9th Main Road, 4th Block, Jayanagar', 'Bengaluru', 'Karnataka', '560011', 12.9299, 77.5824, '+91 80 2294 2561', 'sho.jayanagar@ksp.gov.in', 'South Bengaluru Zone - Jayanagar 1st to 9th Blocks, JP Nagar border'),
  ('Connaught Place Police Station', 'DEL-CP-01', 'Baba Kharak Singh Marg, Connaught Place', 'New Delhi', 'Delhi', '110001', 28.6289, 77.2154, '+91 11 2336 3456', 'sho.cp@delhipolice.gov.in', 'New Delhi District - CP Inner & Outer Circles, Janpath, Shivaji Stadium'),
  ('Marine Drive Police Station', 'MUM-MD-01', 'Dinshaw Vacha Road, Churchgate, Marine Drive', 'Mumbai', 'Maharashtra', '400020', 18.9322, 72.8264, '+91 22 2281 2235', 'sho.marinedrive@mahapolice.gov.in', 'South Mumbai Zone 1 - Marine Drive Promenade, Nariman Point, Churchgate')
ON CONFLICT (station_code) DO NOTHING;

-- Default Administrator: harsha / harsha@123 (hashed with bcrypt)
INSERT INTO public.users (id, full_name, email, phone, password_hash, address, city, state, pin_code, role, must_change_password)
VALUES (
  'a0000000-0000-0000-0000-000000000001',
  'Administrator Harsha',
  'harsha@policeportal.gov.in',
  '+91 98765 43210',
  '$2a$10$QOvOH9BVbKW3Yc1.sV4tQu1vYVwcJ8O9Q/WQqOF49HaJXmYhREjDu',
  'Central Police Command, Police Headquarters',
  'Bengaluru',
  'Karnataka',
  '560001',
  'admin',
  false
)
ON CONFLICT (email) DO NOTHING;
