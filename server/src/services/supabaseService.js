import crypto from 'crypto';
import { supabase, isSupabaseConfigured } from '../config/supabase.js';
import { initialPoliceStations } from '../utils/seedData.js';

export { supabase, isSupabaseConfigured };

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const isUUID = (str) => {
  return typeof str === 'string' && UUID_REGEX.test(str.trim());
};

/**
 * Convert snake_case Supabase user row to camelCase model
 */
export const toUserObject = (row) => {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    passwordHash: row.password_hash,
    address: row.address || '',
    city: row.city || '',
    state: row.state || '',
    pinCode: row.pin_code || '',
    role: row.role || 'citizen',
    mustChangePassword: Boolean(row.must_change_password),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

/**
 * Convert snake_case Supabase police station row to camelCase model
 */
export const toStationObject = (row) => {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    stationName: row.station_name,
    stationCode: row.station_code,
    address: row.address,
    city: row.city,
    state: row.state,
    pinCode: row.pin_code,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    contactNumber: row.contact_number,
    email: row.email || '',
    jurisdiction: row.jurisdiction,
    isActive: row.is_active !== false,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

/**
 * Convert snake_case Supabase complaint row to camelCase model
 */
export const toComplaintObject = (row, stationObj = null) => {
  if (!row) return null;

  const station =
    stationObj ||
    (row.police_stations ? toStationObject(row.police_stations) : null) || {
      _id: row.selected_police_station_id,
      id: row.selected_police_station_id,
      stationName: 'Police Station',
      stationCode: 'PS',
    };

  return {
    _id: row.id,
    id: row.id,
    trackingId: row.tracking_id,
    userId: row.user_id,
    fullName: row.full_name,
    age: row.age,
    gender: row.gender,
    phone: row.phone,
    email: row.email,
    address: row.address || '',
    city: row.city || '',
    state: row.state || '',
    pinCode: row.pin_code || '',
    complaintTitle: row.complaint_title,
    category: row.category,
    description: row.description,
    incidentDate: row.incident_date,
    incidentTime: row.incident_time,
    incidentLocation: row.incident_location,
    incidentLatitude: Number(row.incident_latitude),
    incidentLongitude: Number(row.incident_longitude),
    suspectInfo: row.suspect_info || '',
    witnessInfo: row.witness_info || '',
    additionalInfo: row.additional_info || '',
    selectedPoliceStationId: station,
    evidenceImages: Array.isArray(row.evidence_images) ? row.evidence_images : [],
    currentStatus: row.current_status,
    assignedAdminId: row.assigned_admin_id,
    officialAcknowledgmentRef: row.official_acknowledgment_ref || '',
    officialActionTaken: row.official_action_taken || '',
    internalNotes: row.internal_notes || '',
    rejectionReason: row.rejection_reason || '',
    submittedAt: row.created_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

/**
 * Convert snake_case tracking history row to camelCase model
 */
export const toTrackingHistoryObject = (row) => {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    complaintId: row.complaint_id,
    previousStatus: row.previous_status,
    newStatus: row.new_status,
    updatedBy: row.updated_by,
    updatedById: row.updated_by_id,
    remarks: row.remarks || '',
    isInternal: Boolean(row.is_internal),
    supportingDocument: row.supporting_document || '',
    createdAt: row.created_at,
  };
};

/**
 * Convert snake_case notification row to camelCase model
 */
export const toNotificationObject = (row) => {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    userId: row.user_id,
    complaintId: row.complaint_id,
    trackingId: row.tracking_id || '',
    title: row.title,
    message: row.message,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at,
  };
};

/* ====================================================================
   USERS SERVICE
==================================================================== */

export const findUserByEmail = async (email) => {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const cleanEmail = email.toLowerCase().trim();
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .ilike('email', cleanEmail)
      .maybeSingle();

    if (error) {
      console.warn('[Supabase] findUserByEmail error:', error.message);
      return null;
    }
    return toUserObject(data);
  } catch (err) {
    console.warn('[Supabase] findUserByEmail exception:', err.message);
    return null;
  }
};

export const findUserById = async (id) => {
  if (!isSupabaseConfigured || !supabase || !id) return null;
  try {
    if (!isUUID(id)) return null;
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      console.warn('[Supabase] findUserById error:', error.message);
      return null;
    }
    return toUserObject(data);
  } catch (err) {
    console.warn('[Supabase] findUserById exception:', err.message);
    return null;
  }
};

export const createUserInSupabase = async (user) => {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const row = {
      id: isUUID(user.id || user._id) ? user.id || user._id : crypto.randomUUID(),
      full_name: (user.fullName || '').trim(),
      email: (user.email || '').toLowerCase().trim(),
      phone: (user.phone || '').trim(),
      password_hash: user.passwordHash,
      address: user.address || '',
      city: user.city || '',
      state: user.state || '',
      pin_code: user.pinCode || '',
      role: user.role || 'citizen',
      must_change_password: Boolean(user.mustChangePassword),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('users')
      .insert(row)
      .select()
      .single();

    if (error) {
      console.error('[Supabase] createUser error:', error.message);
      throw error;
    }
    return toUserObject(data);
  } catch (err) {
    console.error('[Supabase] createUser exception:', err.message);
    throw err;
  }
};

export const updateUserInSupabase = async (id, fields) => {
  if (!isSupabaseConfigured || !supabase || !isUUID(id)) return null;
  try {
    const updates = { updated_at: new Date().toISOString() };
    if (fields.fullName !== undefined) updates.full_name = fields.fullName;
    if (fields.phone !== undefined) updates.phone = fields.phone;
    if (fields.address !== undefined) updates.address = fields.address;
    if (fields.city !== undefined) updates.city = fields.city;
    if (fields.state !== undefined) updates.state = fields.state;
    if (fields.pinCode !== undefined) updates.pin_code = fields.pinCode;
    if (fields.passwordHash !== undefined) updates.password_hash = fields.passwordHash;
    if (fields.mustChangePassword !== undefined) updates.must_change_password = fields.mustChangePassword;
    if (fields.role !== undefined) updates.role = fields.role;

    const { data, error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return toUserObject(data);
  } catch (err) {
    console.warn('[Supabase] updateUser exception:', err.message);
    return null;
  }
};

export const getAllUsersFromSupabase = async () => {
  if (!isSupabaseConfigured || !supabase) return [];
  try {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []).map(toUserObject);
  } catch (err) {
    console.warn('[Supabase] getAllUsers exception:', err.message);
    return [];
  }
};

/* ====================================================================
   POLICE STATIONS SERVICE
==================================================================== */

export const getPoliceStationsFromSupabase = async (filter = {}) => {
  if (!isSupabaseConfigured || !supabase) return [];
  try {
    let query = supabase.from('police_stations').select('*').eq('is_active', true);

    if (filter.city) {
      query = query.ilike('city', `%${filter.city}%`);
    }

    const { data, error } = await query.order('city', { ascending: true });
    if (error) throw error;

    let stations = (data || []).map(toStationObject);

    if (filter.search) {
      const q = filter.search.toLowerCase();
      stations = stations.filter(
        (s) =>
          s.stationName.toLowerCase().includes(q) ||
          s.stationCode.toLowerCase().includes(q) ||
          s.city.toLowerCase().includes(q) ||
          s.address.toLowerCase().includes(q)
      );
    }
    return stations;
  } catch (err) {
    console.warn('[Supabase] getPoliceStations exception:', err.message);
    return [];
  }
};

export const getStationByIdFromSupabase = async (stationId) => {
  if (!isSupabaseConfigured || !supabase || !stationId) return null;
  try {
    if (isUUID(stationId)) {
      const { data, error } = await supabase
        .from('police_stations')
        .select('*')
        .eq('id', stationId)
        .maybeSingle();
      if (!error && data) return toStationObject(data);
    }

    // Try finding by station_code if not a UUID
    const { data, error } = await supabase
      .from('police_stations')
      .select('*')
      .eq('station_code', stationId)
      .maybeSingle();

    if (!error && data) return toStationObject(data);
    return null;
  } catch (err) {
    console.warn('[Supabase] getStationById exception:', err.message);
    return null;
  }
};

/**
 * Resolves a valid station UUID from Supabase.
 * If input is not already a valid UUID, look up by code or name or fall back to first active station.
 */
export const resolveStationUuid = async (inputStationId) => {
  if (!isSupabaseConfigured || !supabase) {
    return isUUID(inputStationId) ? inputStationId : null;
  }

  try {
    if (isUUID(inputStationId)) {
      const { data: existing } = await supabase
        .from('police_stations')
        .select('id')
        .eq('id', inputStationId)
        .maybeSingle();
      if (existing?.id) return existing.id;
    }

    // Try matching stationCode or name, or fallback to first active station
    const { data } = await supabase
      .from('police_stations')
      .select('id, station_code, station_name')
      .eq('is_active', true)
      .limit(20);

    if (data && data.length > 0) {
      const match = data.find(
        (s) =>
          s.station_code === inputStationId ||
          s.station_name === inputStationId ||
          (typeof inputStationId === 'string' && inputStationId.includes(s.station_code))
      );
      if (match) return match.id;
      return data[0].id;
    }
  } catch (e) {
    console.warn('[Supabase] resolveStationUuid error:', e.message);
  }
  return isUUID(inputStationId) ? inputStationId : null;
};

/* ====================================================================
   COMPLAINTS SERVICE
==================================================================== */

export const createComplaintInSupabase = async (complaintData) => {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    // Resolve station UUID
    const stationUuid = await resolveStationUuid(complaintData.selectedPoliceStationId);

    // Resolve user UUID if valid
    let userId = complaintData.userId;
    if (!isUUID(userId)) {
      const user = await findUserByEmail(complaintData.email);
      userId = user ? user.id : null;
    }

    const complaintRow = {
      id: isUUID(complaintData.id || complaintData._id)
        ? complaintData.id || complaintData._id
        : crypto.randomUUID(),
      tracking_id: complaintData.trackingId,
      user_id: isUUID(userId) ? userId : null,
      full_name: (complaintData.fullName || '').trim(),
      age: Number(complaintData.age),
      gender: complaintData.gender,
      phone: (complaintData.phone || '').trim(),
      email: (complaintData.email || '').toLowerCase().trim(),
      address: complaintData.address || '',
      city: complaintData.city || '',
      state: complaintData.state || '',
      pin_code: complaintData.pinCode || '',
      complaint_title: (complaintData.complaintTitle || '').trim(),
      category: complaintData.category,
      description: (complaintData.description || '').trim(),
      incident_date: complaintData.incidentDate,
      incident_time: complaintData.incidentTime,
      incident_location: (complaintData.incidentLocation || '').trim(),
      incident_latitude: Number(complaintData.incidentLatitude) || 0,
      incident_longitude: Number(complaintData.incidentLongitude) || 0,
      suspect_info: complaintData.suspectInfo || '',
      witness_info: complaintData.witnessInfo || '',
      additional_info: complaintData.additionalInfo || '',
      selected_police_station_id: stationUuid,
      evidence_images: Array.isArray(complaintData.evidenceImages)
        ? complaintData.evidenceImages
        : [],
      current_status: complaintData.currentStatus || 'Submitted',
      official_acknowledgment_ref: complaintData.officialAcknowledgmentRef || '',
      official_action_taken: complaintData.officialActionTaken || '',
      internal_notes: complaintData.internalNotes || '',
      rejection_reason: complaintData.rejectionReason || '',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data: newComplaint, error } = await supabase
      .from('complaints')
      .insert(complaintRow)
      .select('*, police_stations(*)')
      .single();

    if (error) {
      console.error('[Supabase] createComplaint error:', error.message);
      throw error;
    }

    // Insert Initial Tracking History
    await supabase.from('tracking_histories').insert({
      id: crypto.randomUUID(),
      complaint_id: newComplaint.id,
      previous_status: 'None',
      new_status: 'Submitted',
      updated_by: `Citizen ${complaintData.fullName}`,
      updated_by_id: isUUID(userId) ? userId : null,
      remarks:
        'Complaint registered successfully by citizen. Awaiting administrative verification.',
      is_internal: false,
      created_at: new Date().toISOString(),
    });

    // Insert Citizen Notification
    if (isUUID(userId)) {
      await supabase.from('notifications').insert({
        id: crypto.randomUUID(),
        user_id: userId,
        complaint_id: newComplaint.id,
        tracking_id: complaintData.trackingId,
        title: 'Complaint Registered Successfully',
        message: `Your complaint has been submitted under tracking ID ${complaintData.trackingId}. Initial status: Submitted.`,
        is_read: false,
        created_at: new Date().toISOString(),
      });
    }

    return toComplaintObject(newComplaint);
  } catch (err) {
    console.error('[Supabase] createComplaint exception:', err.message);
    throw err;
  }
};

/**
 * Fetch ONLY complaints belonging to the specific citizen.
 * Strictly checks user_id or email, preventing cross-user complaint exposure!
 */
export const getCitizenComplaintsFromSupabase = async (userId, userEmail) => {
  if (!isSupabaseConfigured || !supabase) return [];
  try {
    const cleanEmail = (userEmail || '').toLowerCase().trim();
    let query = supabase
      .from('complaints')
      .select('*, police_stations(*)');

    if (isUUID(userId) && cleanEmail) {
      query = query.or(`user_id.eq.${userId},email.ilike.${cleanEmail}`);
    } else if (isUUID(userId)) {
      query = query.eq('user_id', userId);
    } else if (cleanEmail) {
      query = query.ilike('email', cleanEmail);
    } else {
      return [];
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []).map((row) => toComplaintObject(row));
  } catch (err) {
    console.warn('[Supabase] getCitizenComplaints exception:', err.message);
    return [];
  }
};

export const getComplaintByTrackingIdFromSupabase = async (trackingId) => {
  if (!isSupabaseConfigured || !supabase || !trackingId) return null;
  try {
    const cleanId = trackingId.trim().toUpperCase();
    const { data, error } = await supabase
      .from('complaints')
      .select('*, police_stations(*)')
      .eq('tracking_id', cleanId)
      .maybeSingle();

    if (error || !data) return null;

    // Fetch tracking histories
    const { data: histories } = await supabase
      .from('tracking_histories')
      .select('*')
      .eq('complaint_id', data.id)
      .order('created_at', { ascending: true });

    return {
      complaint: toComplaintObject(data),
      history: (histories || []).map(toTrackingHistoryObject),
    };
  } catch (err) {
    console.warn('[Supabase] getComplaintByTrackingId exception:', err.message);
    return null;
  }
};

export const getAllComplaintsFromSupabase = async (filters = {}) => {
  if (!isSupabaseConfigured || !supabase) return [];
  try {
    let query = supabase
      .from('complaints')
      .select('*, police_stations(*)');

    if (filters.status && filters.status !== 'All') {
      query = query.eq('current_status', filters.status);
    }
    if (filters.category && filters.category !== 'All') {
      query = query.eq('category', filters.category);
    }
    if (filters.stationId && isUUID(filters.stationId)) {
      query = query.eq('selected_police_station_id', filters.stationId);
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;

    let results = (data || []).map((r) => toComplaintObject(r));

    if (filters.search) {
      const q = filters.search.toLowerCase();
      results = results.filter(
        (c) =>
          c.trackingId.toLowerCase().includes(q) ||
          c.fullName.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.complaintTitle.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.city.toLowerCase().includes(q)
      );
    }

    return results;
  } catch (err) {
    console.warn('[Supabase] getAllComplaints exception:', err.message);
    return [];
  }
};

export const updateComplaintStatusInSupabase = async (
  complaintIdOrTrackingId,
  updates,
  adminUser,
  remarks,
  documentUrl
) => {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    // Find complaint
    let existing;
    if (isUUID(complaintIdOrTrackingId)) {
      const { data } = await supabase
        .from('complaints')
        .select('*')
        .eq('id', complaintIdOrTrackingId)
        .maybeSingle();
      existing = data;
    }
    if (!existing) {
      const { data } = await supabase
        .from('complaints')
        .select('*')
        .eq('tracking_id', complaintIdOrTrackingId.trim().toUpperCase())
        .maybeSingle();
      existing = data;
    }

    if (!existing) return null;

    const previousStatus = existing.current_status;
    const newStatus = updates.currentStatus || previousStatus;

    const patch = {
      updated_at: new Date().toISOString(),
      current_status: newStatus,
    };
    if (updates.assignedAdminId && isUUID(updates.assignedAdminId)) {
      patch.assigned_admin_id = updates.assignedAdminId;
    }
    if (updates.officialAcknowledgmentRef !== undefined) {
      patch.official_acknowledgment_ref = updates.officialAcknowledgmentRef;
    }
    if (updates.officialActionTaken !== undefined) {
      patch.official_action_taken = updates.officialActionTaken;
    }
    if (updates.internalNotes !== undefined) {
      patch.internal_notes = updates.internalNotes;
    }
    if (updates.rejectionReason !== undefined) {
      patch.rejection_reason = updates.rejectionReason;
    }

    const { data: updatedComplaint, error } = await supabase
      .from('complaints')
      .update(patch)
      .eq('id', existing.id)
      .select('*, police_stations(*)')
      .single();

    if (error) throw error;

    // Insert tracking history
    await supabase.from('tracking_histories').insert({
      id: crypto.randomUUID(),
      complaint_id: existing.id,
      previous_status: previousStatus,
      new_status: newStatus,
      updated_by: adminUser?.fullName || 'Police Administrator',
      updated_by_id: isUUID(adminUser?.id || adminUser?._id)
        ? adminUser?.id || adminUser?._id
        : null,
      remarks: remarks || `Status updated from ${previousStatus} to ${newStatus}.`,
      is_internal: Boolean(updates.isInternal),
      supporting_document: documentUrl || '',
      created_at: new Date().toISOString(),
    });

    // Insert Notification to citizen
    if (isUUID(existing.user_id)) {
      await supabase.from('notifications').insert({
        id: crypto.randomUUID(),
        user_id: existing.user_id,
        complaint_id: existing.id,
        tracking_id: existing.tracking_id,
        title: `Complaint Status Updated: ${newStatus}`,
        message: `Your complaint ${existing.tracking_id} status has been updated to "${newStatus}". ${remarks ? `Remarks: ${remarks}` : ''}`,
        is_read: false,
        created_at: new Date().toISOString(),
      });
    }

    // Insert Audit Log
    if (adminUser) {
      await supabase.from('audit_logs').insert({
        id: crypto.randomUUID(),
        administrator_id: isUUID(adminUser.id || adminUser._id)
          ? adminUser.id || adminUser._id
          : null,
        admin_name: adminUser.fullName || 'Admin',
        admin_email: adminUser.email || '',
        action: 'UPDATE_COMPLAINT_STATUS',
        complaint_id: existing.id,
        changes: { previousStatus, newStatus, remarks },
        ip_address: '',
        created_at: new Date().toISOString(),
      });
    }

    return toComplaintObject(updatedComplaint);
  } catch (err) {
    console.warn('[Supabase] updateComplaintStatus exception:', err.message);
    return null;
  }
};

/* ====================================================================
   NOTIFICATIONS SERVICE
==================================================================== */

export const getUserNotificationsFromSupabase = async (userId) => {
  if (!isSupabaseConfigured || !supabase || !isUUID(userId)) return [];
  try {
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []).map(toNotificationObject);
  } catch (err) {
    console.warn('[Supabase] getUserNotifications exception:', err.message);
    return [];
  }
};

export const markNotificationReadInSupabase = async (notifId) => {
  if (!isSupabaseConfigured || !supabase || !isUUID(notifId)) return false;
  try {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notifId);
    return !error;
  } catch (err) {
    return false;
  }
};

/* ====================================================================
   AUDIT LOG SERVICE
==================================================================== */

export const createAuditLogInSupabase = async (auditData) => {
  if (!isSupabaseConfigured || !supabase) return null;
  try {
    const row = {
      id: crypto.randomUUID(),
      administrator_id: isUUID(auditData.administratorId) ? auditData.administratorId : null,
      admin_name: auditData.adminName || 'Admin',
      admin_email: auditData.adminEmail || '',
      action: auditData.action || 'GENERAL_ACTION',
      complaint_id: isUUID(auditData.complaintId) ? auditData.complaintId : null,
      changes: auditData.changes || {},
      ip_address: auditData.ipAddress || '',
      created_at: new Date().toISOString(),
    };
    await supabase.from('audit_logs').insert(row);
  } catch (err) {
    console.warn('[Supabase] createAuditLog exception:', err.message);
  }
};
