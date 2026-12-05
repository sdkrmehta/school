import type { APIRoute } from 'astro';
import { handleFacilityEnquiryPost } from '../../../lib/facilityEnquiryHandler';

export const POST: APIRoute = async (context) => {
  return handleFacilityEnquiryPost('TRANSPORT', context);
};
