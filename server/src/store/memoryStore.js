import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { initialPoliceStations } from '../utils/seedData.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '../../data');

// Ensure data directory exists
try {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
} catch (err) {
  // Ignore on read-only serverless filesystems (e.g. Vercel)
}

class MemoryStore {
  constructor() {
    this.users = [];
    this.policeStations = [];
    this.complaints = [];
    this.trackingHistories = [];
    this.notifications = [];
    this.auditLogs = [];
    this.initialized = false;
  }

  saveToDisk(key) {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const filePath = path.join(DATA_DIR, `${key}.json`);
      fs.writeFileSync(filePath, JSON.stringify(this[key], null, 2), 'utf-8');
    } catch (err) {
      console.warn(`[MemoryStore] Failed to save ${key} to disk:`, err.message);
    }
  }

  loadFromDisk(key) {
    try {
      const filePath = path.join(DATA_DIR, `${key}.json`);
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf-8');
        return JSON.parse(raw);
      }
    } catch (err) {
      console.warn(`[MemoryStore] Failed to load ${key} from disk:`, err.message);
    }
    return null;
  }

  async init() {
    if (this.initialized) return;

    // Load from disk if available
    const savedComplaints = this.loadFromDisk('complaints');
    const savedUsers = this.loadFromDisk('users');
    const savedStations = this.loadFromDisk('policeStations');
    const savedHistories = this.loadFromDisk('trackingHistories');
    const savedNotifications = this.loadFromDisk('notifications');
    const savedAudit = this.loadFromDisk('auditLogs');

    if (savedUsers && savedUsers.length > 0) {
      this.users = savedUsers;
    } else {
      // Seed initial admin: harsha / harsha@123
      const adminUsername = process.env.INITIAL_ADMIN_USERNAME || 'harsha';
      const adminEmail = process.env.INITIAL_ADMIN_EMAIL || 'harsha@policeportal.gov.in';
      const adminPassword = process.env.INITIAL_ADMIN_PASSWORD || 'harsha@123';
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(adminPassword, salt);

      const adminUser = {
        _id: 'admin_harsha_01',
        id: 'admin_harsha_01',
        fullName: 'Administrator Harsha',
        email: adminEmail.toLowerCase(),
        phone: '+91 98765 43210',
        passwordHash,
        address: 'Central Police Command, Police Headquarters',
        city: 'Bengaluru',
        state: 'Karnataka',
        pinCode: '560001',
        role: 'admin',
        mustChangePassword: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.users.push(adminUser);

      // Seed a sample citizen user for quick demo
      const citizenPassword = await bcrypt.hash('citizen@123', salt);
      const demoCitizen = {
        _id: 'citizen_demo_01',
        id: 'citizen_demo_01',
        fullName: 'Rahul Sharma',
        email: 'citizen@example.com',
        phone: '+91 91234 56789',
        passwordHash: citizenPassword,
        address: 'Flat 402, Green Glen Layout, Bellandur',
        city: 'Bengaluru',
        state: 'Karnataka',
        pinCode: '560103',
        role: 'citizen',
        mustChangePassword: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.users.push(demoCitizen);
      this.saveToDisk('users');
    }

    if (savedStations && savedStations.length > 0) {
      this.policeStations = savedStations;
    } else {
      this.policeStations = initialPoliceStations.map((st, idx) => ({
        _id: `station_seed_${idx + 1}`,
        id: `station_seed_${idx + 1}`,
        ...st,
        createdAt: new Date(),
        updatedAt: new Date(),
      }));
      this.saveToDisk('policeStations');
    }

    this.complaints = savedComplaints || [];
    this.trackingHistories = savedHistories || [];
    this.notifications = savedNotifications || [];
    this.auditLogs = savedAudit || [];

    this.initialized = true;
    console.log(`[MemoryStore] Initialized. Loaded ${this.complaints.length} complaints, ${this.users.length} users, ${this.policeStations.length} stations from persistent store.`);
  }
}

export const memoryStore = new MemoryStore();
