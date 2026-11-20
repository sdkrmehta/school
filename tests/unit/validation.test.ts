import { describe, it, expect } from 'vitest';
import {
  phoneSchema,
  emailSchema,
  admissionEnquirySchema,
  contactMessageSchema,
  facilityEnquirySchema,
  adminLoginSchema,
  busRouteSchema,
} from '../../src/lib/validation';

describe('Validation Schemas Unit Tests', () => {
  describe('phoneSchema', () => {
    it('accepts valid 10-digit Indian phone numbers', () => {
      expect(phoneSchema.safeParse('9876543210').success).toBe(true);
      expect(phoneSchema.safeParse('+919876543210').success).toBe(true);
      expect(phoneSchema.safeParse('6200000000').success).toBe(true);
    });

    it('rejects invalid phone numbers', () => {
      expect(phoneSchema.safeParse('12345').success).toBe(false);
      expect(phoneSchema.safeParse('5555555555').success).toBe(false); // starts with 5
      expect(phoneSchema.safeParse('abcd1234ef').success).toBe(false);
    });
  });

  describe('emailSchema', () => {
    it('validates and normalizes valid emails', () => {
      const res = emailSchema.safeParse('  PARENT@GMAIL.COM ');
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data).toBe('parent@gmail.com');
      }
    });

    it('rejects invalid email formats', () => {
      expect(emailSchema.safeParse('not-an-email').success).toBe(false);
      expect(emailSchema.safeParse('missing@domain').success).toBe(false);
    });
  });

  describe('admissionEnquirySchema', () => {
    it('validates a complete valid admission submission', () => {
      const input = {
        studentName: 'Aarav Kumar',
        applyingForGrade: 'Class V',
        parentName: 'Ramesh Kumar',
        phone: '9876543210',
        email: 'ramesh@example.com',
        isHostelRequired: true,
        isTransportRequired: false,
        relationship: 'Father',
        state: 'Jharkhand',
      };

      const result = admissionEnquirySchema.safeParse(input);
      expect(result.success).toBe(true);
    });

    it('rejects an invalid grade outside Nursery to Class VIII', () => {
      const input = {
        studentName: 'Aarav Kumar',
        // @ts-ignore
        applyingForGrade: 'Class XII',
        parentName: 'Ramesh Kumar',
        phone: '9876543210',
        email: 'ramesh@example.com',
      };

      const result = admissionEnquirySchema.safeParse(input);
      expect(result.success).toBe(false);
    });
  });

  describe('contactMessageSchema', () => {
    it('validates a proper contact message', () => {
      const input = {
        fullName: 'Sunita Devi',
        email: 'sunita@example.com',
        phone: '9876543210',
        subject: 'Hostel admission timings',
        message: 'I would like to inquire about the boarding schedule for Class VI.',
      };

      const result = contactMessageSchema.safeParse(input);
      expect(result.success).toBe(true);
    });

    it('rejects short messages less than 10 characters', () => {
      const input = {
        fullName: 'Sunita Devi',
        email: 'sunita@example.com',
        phone: '9876543210',
        subject: 'Help',
        message: 'Hi',
      };

      const result = contactMessageSchema.safeParse(input);
      expect(result.success).toBe(false);
    });
  });

  describe('facilityEnquirySchema', () => {
    it('accepts hostel and transport facility inquiries', () => {
      const hostelInput = {
        facilityType: 'HOSTEL',
        parentName: 'Mohan Singh',
        studentName: 'Rohan Singh',
        grade: 'Class VII',
        phone: '9876543210',
        details: 'Looking for residential boarding from April session.',
      };

      expect(facilityEnquirySchema.safeParse(hostelInput).success).toBe(true);

      const transportInput = {
        facilityType: 'TRANSPORT',
        parentName: 'Mohan Singh',
        studentName: 'Rohan Singh',
        grade: 'Class III',
        phone: '9876543210',
        details: 'Pickup required near Arki Block Chowk.',
      };

      expect(facilityEnquirySchema.safeParse(transportInput).success).toBe(true);
    });
  });

  describe('adminLoginSchema', () => {
    it('validates admin email and minimum password length', () => {
      expect(
        adminLoginSchema.safeParse({
          email: 'admin@sbpublicschool.in',
          password: 'AdminPassword123!',
        }).success
      ).toBe(true);

      expect(
        adminLoginSchema.safeParse({
          email: 'admin@sbpublicschool.in',
          password: '123',
        }).success
      ).toBe(false);
    });
  });

  describe('busRouteSchema', () => {
    it('validates route data structure', () => {
      const route = {
        routeNumber: 'Route 1',
        routeName: 'Arki Central & Sindri Circuit',
        description: 'Connecting Arki Block to S.B. Public School',
        capacity: 40,
      };

      expect(busRouteSchema.safeParse(route).success).toBe(true);
    });
  });
});
