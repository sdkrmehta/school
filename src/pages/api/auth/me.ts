import type { APIRoute } from 'astro';
import { getAuthenticatedAdmin } from '../../../services/authService';

export const GET: APIRoute = async ({ request }) => {
  const admin = await getAuthenticatedAdmin(request);

  if (!admin) {
    return new Response(JSON.stringify({ authenticated: false }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ authenticated: true, user: admin }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
