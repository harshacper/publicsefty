import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { isConnectedToMongo } from '../config/db.js';
import { memoryStore } from '../store/memoryStore.js';
import {
  findUserById,
  findUserByEmail,
  createUserInSupabase,
  isSupabaseConfigured,
  isUUID,
} from '../services/supabaseService.js';

export const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Access denied. Authentication token is missing.',
    });
  }

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'police_complaint_super_secret_jwt_key_2026_secured'
    );

    let user = null;

    // 1. Try Supabase
    if (isSupabaseConfigured) {
      if (decoded.id && isUUID(decoded.id)) {
        user = await findUserById(decoded.id);
      }
      if (!user && decoded.email) {
        user = await findUserByEmail(decoded.email);
      }
      // If legacy admin ID
      if (
        !user &&
        (decoded.id === 'admin_harsha_01' ||
          decoded.id === 'harsha' ||
          decoded.role === 'admin')
      ) {
        user = await findUserByEmail(
          process.env.INITIAL_ADMIN_EMAIL || 'harsha@policeportal.gov.in'
        );
      }
    }

    // 2. Try MongoDB if connected
    if (!user && isConnectedToMongo && decoded.id) {
      try {
        user = await User.findById(decoded.id).select('-passwordHash');
      } catch (e) {}
    }

    // 3. Fallback to memoryStore
    if (!user) {
      const cleanEmail = (decoded.email || '').toLowerCase().trim();
      const memUser = memoryStore.users.find(
        (u) =>
          String(u._id) === String(decoded.id) ||
          String(u.id) === String(decoded.id) ||
          (cleanEmail && (u.email || '').toLowerCase().trim() === cleanEmail)
      );
      if (memUser) {
        // Automatically sync into Supabase so subsequent queries find the user immediately
        if (isSupabaseConfigured) {
          try {
            const synced = await createUserInSupabase(memUser);
            if (synced) user = synced;
          } catch (e) {}
        }
        if (!user) {
          const { passwordHash, ...safeUser } = memUser;
          user = safeUser;
        }
      }
    }

    // 4. Auto-recover valid verified JWT session into Supabase if missing (e.g., stateless serverless or legacy token)
    if (!user && isSupabaseConfigured && decoded.email) {
      const cleanEmail = decoded.email.toLowerCase().trim();
      try {
        user = await createUserInSupabase({
          id: isUUID(decoded.id) ? decoded.id : undefined,
          fullName: decoded.fullName || cleanEmail.split('@')[0] || 'Citizen User',
          email: cleanEmail,
          phone: decoded.phone || 'Not Provided',
          passwordHash: 'SESSION_RECOVERED_USER',
          role: decoded.role || 'citizen',
          mustChangePassword: false,
        });
        console.log(`[AuthMiddleware] Auto-recovered verified session user in Supabase: ${cleanEmail}`);
      } catch (recoveryErr) {
        // Handle concurrent request race condition on unique email
        user = await findUserByEmail(cleanEmail);
      }
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'The user belonging to this session token no longer exists. Please log in again.',
      });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired authentication session. Please login again.',
    });
  }
};
