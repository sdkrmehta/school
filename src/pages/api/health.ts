import type { APIRoute } from 'astro';
import prisma from '../../db/prisma';
import { jsonResponse } from '../../lib/http';

export const GET: APIRoute = async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return jsonResponse(
      {
        status: 'ok',
        database: 'connected',
        timestamp: new Date().toISOString(),
      },
      200
    );
  } catch (err) {
    console.error('[API:health Error]', err);
    return jsonResponse(
      {
        status: 'degraded',
        database: 'disconnected',
        timestamp: new Date().toISOString(),
      },
      503
    );
  }
};
