import Complaint, { COMPLAINT_CATEGORIES } from '../models/Complaint.js';
import TrackingHistory from '../models/TrackingHistory.js';
import Notification from '../models/Notification.js';
import PoliceStation from '../models/PoliceStation.js';
import { isConnectedToMongo } from '../config/db.js';
import { memoryStore } from '../store/memoryStore.js';
import cloudinary, { isCloudinaryConfigured } from '../config/cloudinary.js';
import fs from 'fs';
import {
  createComplaintInSupabase,
  getCitizenComplaintsFromSupabase,
  getComplaintByTrackingIdFromSupabase,
  updateUserInSupabase,
  isSupabaseConfigured,
  isUUID,
} from '../services/supabaseService.js';

// Helper to generate a unique formal tracking ID
const generateTrackingId = () => {
  const year = new Date().getFullYear();
  const randomNum = Math.floor(10000 + Math.random() * 90000);
  return `CMP-${year}-${randomNum}`;
};

// @desc    Register a new complaint (Sections A to F)
// @route   POST /api/complaints
// @access  Private (Citizen)
export const createComplaint = async (req, res, next) => {
  try {
    const userId = req.user.id || req.user._id;
    const {
      fullName,
      age,
      gender,
      phone,
      email,
      address,
      city,
      state,
      pinCode,
      complaintTitle,
      category,
      description,
      incidentDate,
      incidentTime,
      incidentLocation,
      incidentLatitude,
      incidentLongitude,
      suspectInfo,
      witnessInfo,
      additionalInfo,
      selectedPoliceStationId,
    } = req.body;

    // Validate essential fields
    if (
      !fullName ||
      !age ||
      !gender ||
      !phone ||
      !email ||
      !complaintTitle ||
      !category ||
      !description ||
      !incidentDate ||
      !incidentTime ||
      !incidentLocation ||
      incidentLatitude === undefined ||
      incidentLongitude === undefined ||
      !selectedPoliceStationId
    ) {
      return res.status(400).json({
        success: false,
        message: 'Please complete all required fields across Sections A through D before submitting.',
      });
    }

    // Sync auto-recovered user profile details into Supabase if incomplete
    if (
      isSupabaseConfigured &&
      isUUID(userId) &&
      (req.user.phone === 'Not Provided' || !req.user.phone)
    ) {
      updateUserInSupabase(userId, {
        fullName: fullName.trim(),
        phone: phone.trim(),
        address: address || '',
        city: city || '',
        state: state || '',
        pinCode: pinCode || '',
      }).catch(() => {});
    }

    // Process uploaded evidence files
    const evidenceImages = [];
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        if (isCloudinaryConfigured) {
          try {
            const uploadRes = await cloudinary.uploader.upload(file.path, {
              folder: 'police_complaints_evidence',
              resource_type: 'image',
            });
            evidenceImages.push({
              url: uploadRes.secure_url,
              publicId: uploadRes.public_id,
              fileName: file.originalname,
              fileType: file.mimetype,
              fileSize: file.size,
              uploadedAt: new Date(),
            });
            fs.unlinkSync(file.path);
          } catch (uploadErr) {
            console.warn('[Cloudinary Upload Error]', uploadErr.message);
            const relativePath = `/uploads/evidence/${file.filename}`;
            evidenceImages.push({
              url: relativePath,
              publicId: file.filename,
              fileName: file.originalname,
              fileType: file.mimetype,
              fileSize: file.size,
              uploadedAt: new Date(),
            });
          }
        } else if (process.env.VERCEL && file.size <= 2 * 1024 * 1024) {
          try {
            const fileBuffer = fs.readFileSync(file.path);
            const dataUri = `data:${file.mimetype};base64,${fileBuffer.toString('base64')}`;
            evidenceImages.push({
              url: dataUri,
              publicId: file.filename,
              fileName: file.originalname,
              fileType: file.mimetype,
              fileSize: file.size,
              uploadedAt: new Date(),
            });
            fs.unlinkSync(file.path);
          } catch (readErr) {
            const relativePath = `/uploads/evidence/${file.filename}`;
            evidenceImages.push({
              url: relativePath,
              publicId: file.filename,
              fileName: file.originalname,
              fileType: file.mimetype,
              fileSize: file.size,
              uploadedAt: new Date(),
            });
          }
        } else {
          const relativePath = `/uploads/evidence/${file.filename}`;
          evidenceImages.push({
            url: relativePath,
            publicId: file.filename,
            fileName: file.originalname,
            fileType: file.mimetype,
            fileSize: file.size,
            uploadedAt: new Date(),
          });
        }
      }
    }

    const trackingId = generateTrackingId();
    let newComplaint = null;

    // 1. Save directly into Supabase (Primary Cloud Store)
    if (isSupabaseConfigured) {
      try {
        newComplaint = await createComplaintInSupabase({
          trackingId,
          userId,
          fullName: fullName.trim(),
          age: Number(age),
          gender,
          phone: phone.trim(),
          email: email.trim().toLowerCase(),
          address: address || '',
          city: city || '',
          state: state || '',
          pinCode: pinCode || '',
          complaintTitle: complaintTitle.trim(),
          category,
          description: description.trim(),
          incidentDate,
          incidentTime,
          incidentLocation: incidentLocation.trim(),
          incidentLatitude: Number(incidentLatitude),
          incidentLongitude: Number(incidentLongitude),
          suspectInfo: suspectInfo || '',
          witnessInfo: witnessInfo || '',
          additionalInfo: additionalInfo || '',
          selectedPoliceStationId,
          evidenceImages,
          currentStatus: 'Submitted',
        });
        console.log(`[Supabase] Complaint saved to Supabase: ${trackingId} (${newComplaint.id})`);
      } catch (supabaseErr) {
        console.warn('[Supabase] Failed to save complaint to Supabase, continuing with local store:', supabaseErr.message);
      }
    }

    // 2. Save into MongoDB if connected
    if (isConnectedToMongo) {
      try {
        const mongoComplaint = await Complaint.create({
          trackingId,
          userId,
          fullName: fullName.trim(),
          age: Number(age),
          gender,
          phone: phone.trim(),
          email: email.trim().toLowerCase(),
          address: address || '',
          city: city || '',
          state: state || '',
          pinCode: pinCode || '',
          complaintTitle: complaintTitle.trim(),
          category,
          description: description.trim(),
          incidentDate,
          incidentTime,
          incidentLocation: incidentLocation.trim(),
          incidentLatitude: Number(incidentLatitude),
          incidentLongitude: Number(incidentLongitude),
          suspectInfo: suspectInfo || '',
          witnessInfo: witnessInfo || '',
          additionalInfo: additionalInfo || '',
          selectedPoliceStationId,
          evidenceImages,
          currentStatus: 'Submitted',
        });

        await TrackingHistory.create({
          complaintId: mongoComplaint._id,
          previousStatus: 'None',
          newStatus: 'Submitted',
          updatedBy: `Citizen ${fullName}`,
          updatedById: userId,
          remarks: 'Complaint registered successfully by citizen. Awaiting administrative verification.',
          isInternal: false,
        });

        await Notification.create({
          userId,
          complaintId: mongoComplaint._id,
          trackingId,
          title: 'Complaint Registered Successfully',
          message: `Your complaint has been submitted under tracking ID ${trackingId}. Initial status: Submitted.`,
        });

        if (!newComplaint) newComplaint = mongoComplaint;
      } catch (mongoErr) {
        console.warn('[MongoDB] Complaint create error:', mongoErr.message);
      }
    }

    // 3. Fallback / Local sync into memoryStore
    const complaintId = newComplaint?.id || `complaint_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const memComplaint = {
      _id: complaintId,
      id: complaintId,
      trackingId,
      userId: String(userId),
      fullName: fullName.trim(),
      age: Number(age),
      gender,
      phone: phone.trim(),
      email: email.trim().toLowerCase(),
      address: address || '',
      city: city || '',
      state: state || '',
      pinCode: pinCode || '',
      complaintTitle: complaintTitle.trim(),
      category,
      description: description.trim(),
      incidentDate,
      incidentTime,
      incidentLocation: incidentLocation.trim(),
      incidentLatitude: Number(incidentLatitude),
      incidentLongitude: Number(incidentLongitude),
      suspectInfo: suspectInfo || '',
      witnessInfo: witnessInfo || '',
      additionalInfo: additionalInfo || '',
      selectedPoliceStationId,
      evidenceImages,
      currentStatus: 'Submitted',
      assignedAdminId: null,
      officialAcknowledgmentRef: '',
      officialActionTaken: '',
      internalNotes: '',
      submittedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    memoryStore.complaints.unshift(memComplaint);

    memoryStore.trackingHistories.push({
      _id: `th_${Date.now()}`,
      complaintId,
      previousStatus: 'None',
      newStatus: 'Submitted',
      updatedBy: `Citizen ${fullName}`,
      updatedById: userId,
      remarks: 'Complaint registered successfully by citizen. Awaiting administrative verification.',
      isInternal: false,
      createdAt: new Date(),
    });

    memoryStore.notifications.unshift({
      _id: `notif_${Date.now()}`,
      userId,
      complaintId,
      trackingId,
      title: 'Complaint Registered Successfully',
      message: `Your complaint has been submitted under tracking ID ${trackingId}. Initial status: Submitted.`,
      isRead: false,
      createdAt: new Date(),
    });

    memoryStore.saveToDisk('complaints');
    memoryStore.saveToDisk('trackingHistories');
    memoryStore.saveToDisk('notifications');

    if (!newComplaint) newComplaint = memComplaint;

    // Populate police station details for immediate response & acknowledgment slip
    let stationObj = null;
    if (newComplaint.selectedPoliceStationId && typeof newComplaint.selectedPoliceStationId === 'object') {
      stationObj = newComplaint.selectedPoliceStationId;
    } else if (isConnectedToMongo) {
      try {
        stationObj = await PoliceStation.findById(selectedPoliceStationId);
      } catch (e) {}
    }
    if (!stationObj) {
      stationObj = memoryStore.policeStations.find(
        (s) => String(s._id) === String(selectedPoliceStationId) || String(s.id) === String(selectedPoliceStationId)
      );
    }

    const responseComplaint = {
      ...(typeof newComplaint.toObject === 'function' ? newComplaint.toObject() : newComplaint),
      selectedPoliceStationId: stationObj || { stationName: 'Police Station', stationCode: 'PS' },
    };

    res.status(201).json({
      success: true,
      message: 'Complaint submitted successfully.',
      trackingId,
      complaint: responseComplaint,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all complaints submitted by the current citizen
// @route   GET /api/complaints/my
// @access  Private (Citizen)
export const getMyComplaints = async (req, res, next) => {
  try {
    const userId = String(req.user.id || req.user._id || '');
    const userEmail = (req.user.email || '').toLowerCase().trim();
    const userPhone = (req.user.phone || '').replace(/[^0-9]/g, '');
    let complaints = [];

    // 1. Fetch from Supabase (Primary Real-Time Cloud Store)
    if (isSupabaseConfigured) {
      complaints = await getCitizenComplaintsFromSupabase(userId, userEmail);
      return res.json({
        success: true,
        count: complaints.length,
        complaints,
      });
    }

    // 2. Fallback to MongoDB if Supabase not configured
    if (isConnectedToMongo) {
      const orConditions = [];
      if (userId) orConditions.push({ userId });
      if (userEmail) orConditions.push({ email: userEmail });

      const query = orConditions.length > 0 ? { $or: orConditions } : { userId };
      complaints = await Complaint.find(query)
        .populate('selectedPoliceStationId', 'stationName stationCode address contactNumber city email jurisdiction')
        .sort({ createdAt: -1 });

      return res.json({
        success: true,
        count: complaints.length,
        complaints,
      });
    }

    // 3. Fallback to memoryStore with STRICT user matching
    const filtered = memoryStore.complaints.filter((c) => {
      const cUserId = String(c.userId?._id || c.userId?.id || c.userId || '');
      const cEmail = (c.email || '').toLowerCase().trim();
      const cPhone = (c.phone || '').replace(/[^0-9]/g, '');

      const matchesId = Boolean(userId && cUserId === userId);
      const matchesEmail = Boolean(userEmail && cEmail === userEmail);
      const matchesPhone = Boolean(userPhone && cPhone && cPhone === userPhone);

      return matchesId || matchesEmail || matchesPhone;
    });

    complaints = filtered
      .map((c) => {
        const station = memoryStore.policeStations.find(
          (s) => String(s._id) === String(c.selectedPoliceStationId?._id || c.selectedPoliceStationId)
        );
        return {
          ...c,
          selectedPoliceStationId: station || c.selectedPoliceStationId || { stationName: 'Police Station' },
        };
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json({
      success: true,
      count: complaints.length,
      complaints,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single complaint details with timeline tracking history
// @route   GET /api/complaints/:trackingId
// @access  Private or Public with Tracking ID & validation
export const getComplaintByTrackingId = async (req, res, next) => {
  try {
    const { trackingId } = req.params;
    const cleanId = trackingId.trim().toUpperCase();

    let complaint = null;
    let history = [];

    // 1. Fetch from Supabase
    if (isSupabaseConfigured) {
      const result = await getComplaintByTrackingIdFromSupabase(cleanId);
      if (result) {
        complaint = result.complaint;
        history = result.history;
      }
    }

    // 2. Fetch from MongoDB
    if (!complaint && isConnectedToMongo) {
      const mongoComplaint = await Complaint.findOne({ trackingId: cleanId })
        .populate('selectedPoliceStationId', 'stationName stationCode address contactNumber city email jurisdiction')
        .populate('assignedAdminId', 'fullName email');

      if (mongoComplaint) {
        complaint = mongoComplaint;
        const historyFilter = { complaintId: mongoComplaint._id };
        if (!req.user || req.user.role === 'citizen') {
          historyFilter.isInternal = false;
        }
        history = await TrackingHistory.find(historyFilter).sort({ createdAt: 1 });
      }
    }

    // 3. Fallback to memoryStore
    if (!complaint) {
      const memComplaint = memoryStore.complaints.find((c) => c.trackingId?.toUpperCase() === cleanId);
      if (memComplaint) {
        const station = memoryStore.policeStations.find(
          (s) => String(s._id) === String(memComplaint.selectedPoliceStationId) || String(s.id) === String(memComplaint.selectedPoliceStationId)
        );
        const assignedAdmin = memoryStore.users.find(
          (u) => String(u._id) === String(memComplaint.assignedAdminId) || String(u.id) === String(memComplaint.assignedAdminId)
        );
        complaint = {
          ...memComplaint,
          selectedPoliceStationId: station || { stationName: 'Police Station' },
          assignedAdminId: assignedAdmin || null,
        };

        const isAdmin = req.user && ['admin', 'police_officer'].includes(req.user.role);
        history = memoryStore.trackingHistories
          .filter((th) => String(th.complaintId) === String(memComplaint._id) || String(th.complaintId) === String(memComplaint.id))
          .filter((th) => (isAdmin ? true : !th.isInternal))
          .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      }
    }

    if (!complaint) {
      return res.status(404).json({
        success: false,
        message: `Complaint with tracking ID "${cleanId}" was not found. Please verify the tracking number.`,
      });
    }

    // Mask sensitive details for unauthenticated/citizen requests
    let complaintData = typeof complaint.toObject === 'function' ? complaint.toObject() : { ...complaint };
    if (!req.user || req.user.role === 'citizen') {
      delete complaintData.internalNotes;
    }

    res.json({
      success: true,
      complaint: complaintData,
      trackingHistory: history,
    });
  } catch (error) {
    next(error);
  }
};
