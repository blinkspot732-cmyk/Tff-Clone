import { openDB, type IDBPDatabase } from 'idb';
import type { Product, Message, Profile, Chat, Notification } from './supabase';

const DB_NAME = 'marketplace-db';
const DB_VERSION = 1;

let dbInstance: IDBPDatabase | null = null;

async function getDB() {
  if (dbInstance) return dbInstance;
  dbInstance = await openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('products')) {
        const ps = db.createObjectStore('products', { keyPath: 'id' });
        ps.createIndex('status', 'status');
        ps.createIndex('created_at', 'created_at');
      }
      if (!db.objectStoreNames.contains('messages')) {
        const ms = db.createObjectStore('messages', { keyPath: 'id' });
        ms.createIndex('chat_id', 'chat_id');
      }
      if (!db.objectStoreNames.contains('chats')) {
        db.createObjectStore('chats', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('profiles')) {
        db.createObjectStore('profiles', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('notifications')) {
        db.createObjectStore('notifications', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('drafts')) {
        db.createObjectStore('drafts', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('queue')) {
        db.createObjectStore('queue', { keyPath: 'id', autoIncrement: true });
      }
    },
  });
  return dbInstance;
}

export const offlineDB = {
  async saveProducts(products: Product[]) {
    try {
      const db = await getDB();
      const tx = db.transaction('products', 'readwrite');
      await Promise.all(products.map(p => tx.store.put(p)));
      await tx.done;
    } catch { /* ignore offline errors */ }
  },

  async getProducts(): Promise<Product[]> {
    try {
      const db = await getDB();
      return await db.getAll('products');
    } catch { return []; }
  },

  async saveMessages(messages: Message[]) {
    try {
      const db = await getDB();
      const tx = db.transaction('messages', 'readwrite');
      await Promise.all(messages.map(m => tx.store.put(m)));
      await tx.done;
    } catch { /* ignore */ }
  },

  async getMessages(chatId: string): Promise<Message[]> {
    try {
      const db = await getDB();
      const all = await db.getAllFromIndex('messages', 'chat_id', chatId);
      return all.sort((a, b) => a.created_at.localeCompare(b.created_at));
    } catch { return []; }
  },

  async saveChats(chats: Chat[]) {
    try {
      const db = await getDB();
      const tx = db.transaction('chats', 'readwrite');
      await Promise.all(chats.map(c => tx.store.put(c)));
      await tx.done;
    } catch { /* ignore */ }
  },

  async getChats(): Promise<Chat[]> {
    try {
      const db = await getDB();
      return await db.getAll('chats');
    } catch { return []; }
  },

  async saveProfile(profile: Profile) {
    try {
      const db = await getDB();
      await db.put('profiles', profile);
    } catch { /* ignore */ }
  },

  async getProfile(id: string): Promise<Profile | undefined> {
    try {
      const db = await getDB();
      return await db.get('profiles', id);
    } catch { return undefined; }
  },

  async saveNotifications(notifications: Notification[]) {
    try {
      const db = await getDB();
      const tx = db.transaction('notifications', 'readwrite');
      await Promise.all(notifications.map(n => tx.store.put(n)));
      await tx.done;
    } catch { /* ignore */ }
  },

  async getNotifications(): Promise<Notification[]> {
    try {
      const db = await getDB();
      const all = await db.getAll('notifications');
      return all.sort((a, b) => b.created_at.localeCompare(a.created_at));
    } catch { return []; }
  },

  async saveDraft(draft: Record<string, unknown>) {
    try {
      const db = await getDB();
      await db.put('drafts', { ...draft, id: 'product-draft' });
    } catch { /* ignore */ }
  },

  async getDraft(): Promise<Record<string, unknown> | undefined> {
    try {
      const db = await getDB();
      return await db.get('drafts', 'product-draft');
    } catch { return undefined; }
  },

  async clearDraft() {
    try {
      const db = await getDB();
      await db.delete('drafts', 'product-draft');
    } catch { /* ignore */ }
  },

  async enqueueAction(action: { type: string; data: unknown }) {
    try {
      const db = await getDB();
      await db.add('queue', { ...action, timestamp: Date.now() });
    } catch { /* ignore */ }
  },

  async getQueue(): Promise<Array<{ id: number; type: string; data: unknown; timestamp: number }>> {
    try {
      const db = await getDB();
      return await db.getAll('queue');
    } catch { return []; }
  },

  async removeFromQueue(id: number) {
    try {
      const db = await getDB();
      await db.delete('queue', id);
    } catch { /* ignore */ }
  },
};
