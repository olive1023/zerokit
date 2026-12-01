import Dexie, { type Table } from 'dexie';
import type { AmmoLoad, MaintenanceEvent, PhotoRec, Profile, User, ZeroLogEntry } from './types';

export class ZeroKitDB extends Dexie {
  users!: Table<User, string>;
  profiles!: Table<Profile, string>;
  ammo!: Table<AmmoLoad, string>;
  zeroLog!: Table<ZeroLogEntry, string>;
  maintenance!: Table<MaintenanceEvent, string>;
  photos!: Table<PhotoRec, string>;
  constructor(name = 'zerokit') {
    super(name);
    this.version(1).stores({
      users: 'id, &username',
      profiles: 'id, userId',
      ammo: 'id, userId',
      zeroLog: 'id, userId, profileId, date',
      maintenance: 'id, userId, profileId, date',
      photos: 'id, userId',
    });
  }
}

export const db = new ZeroKitDB();
