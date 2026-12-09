import { prisma } from './db.js';

// The settings table always has exactly one row (id = 1). Created on first use with the defaults from the schema.
export const getSettings = () => prisma.storeSetting.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });

