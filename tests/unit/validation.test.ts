import { describe, it, expect } from 'vitest';
import {
  phoneSchema,
  emailSchema,
  admissionEnquirySchema,
  contactMessageSchema,
  facilityEnquirySchema,
  unifiedEnquirySchema,
  adminLoginSchema,
  busRouteSchema,
  strongPasswordSchema,
  mfaVerifySchema,
  resetPasswordSchema,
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
      expect(phoneSchema.safeParse('5555555555').success).toBe(false);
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
    it('validates a complete valid admission submission with parental consent', () => {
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
        consentAccepted: true,
        guardianConfirmed: true,
      };

      const result = admissionEnquirySchema.safeParse(input);
      expect(result.success).toBe(true);
    });

    it('rejects admission submission without explicit consent and guardian confirmation', () => {
      const missingConsent = admissionEnquirySchema.safeParse({
        studentName: 'Aarav Kumar',
        applyingForGrade: 'Class V',
        parentName: 'Ramesh Kumar',
        phone: '9876543210',
        email: 'ramesh@example.com',
        consentAccepted: false,
        guardianConfirmed: true,
      });
      expect(missingConsent.success).toBe(false);

      const missingGuardian = admissionEnquirySchema.safeParse({
        studentName: 'Aarav Kumar',
        applyingForGrade: 'Class V',
        parentName: 'Ramesh Kumar',
        phone: '9876543210',
        email: 'ramesh@example.com',
        consentAccepted: true,
        guardianConfirmed: false,
      });
      expect(missingGuardian.success).toBe(false);
    });

    it('rejects an invalid grade outside Nursery to Class VIII', () => {
      const input = {
        studentName: 'Aarav Kumar',
        // @ts-ignore
        applyingForGrade: 'Class XII',
        parentName: 'Ramesh Kumar',
        phone: '9876543210',
        email: 'ramesh@example.com',
        consentAccepted: true,
        guardianConfirmed: true,
      };

      const result = admissionEnquirySchema.safeParse(input);
      expect(result.success).toBe(false);
    });
  });

  describe('contactMessageSchema', () => {
    it('validates a proper contact message with consent', () => {
      const input = {
        fullName: 'Sunita Devi',
        email: 'sunita@example.com',
        phone: '9876543210',
        subject: 'Hostel admission timings',
        message: 'I would like to inquire about the boarding schedule for Class VI.',
        consentAccepted: true,
      };

      const result = contactMessageSchema.safeParse(input);
      expect(result.success).toBe(true);
    });

    it('rejects contact messages without consent or short messages', () => {
      expect(
        contactMessageSchema.safeParse({
          fullName: 'Sunita Devi',
          email: 'sunita@example.com',
          phone: '9876543210',
          subject: 'Help',
          message: 'Valid length message text here',
          consentAccepted: false,
        }).success
      ).toBe(false);

      expect(
        contactMessageSchema.safeParse({
          fullName: 'Sunita Devi',
          email: 'sunita@example.com',
          phone: '9876543210',
          subject: 'Help',
          message: 'Hi',
          consentAccepted: true,
        }).success
      ).toBe(false);
    });
  });

  describe('facilityEnquirySchema', () => {
    it('accepts hostel and transport facility inquiries with guardian consent', () => {
      const hostelInput = {
        facilityType: 'HOSTEL',
        parentName: 'Mohan Singh',
        studentName: 'Rohan Singh',
        grade: 'Class VII',
        phone: '9876543210',
        details: 'Looking for residential boarding from April session.',
        consentAccepted: true,
        guardianConfirmed: true,
      };

      expect(facilityEnquirySchema.safeParse(hostelInput).success).toBe(true);

      const transportInput = {
        facilityType: 'TRANSPORT',
        parentName: 'Mohan Singh',
        studentName: 'Rohan Singh',
        grade: 'Class III',
        phone: '9876543210',
        details: 'Pickup required near Arki Block Chowk.',
        consentAccepted: true,
        guardianConfirmed: true,
      };

      expect(facilityEnquirySchema.safeParse(transportInput).success).toBe(true);
    });
  });

  describe('unifiedEnquirySchema', () => {
    it('rejects empty section selections', () => {
      expect(
        unifiedEnquirySchema.safeParse({
          sections: [],
          parentName: 'Mohan Singh',
          phone: '9876543210',
          consentAccepted: true,
        }).success
      ).toBe(false);
    });

    it('accepts combined HOSTEL + TRANSPORT without mandatory email when guardian confirms', () => {
      const res = unifiedEnquirySchema.safeParse({
        sections: ['HOSTEL', 'TRANSPORT', 'HOSTEL'],
        parentName: 'Mohan Singh',
        phone: '9876543210',
        studentName: 'Rohan Singh',
        grade: 'Class IV',
        hostelDetails: 'Boys wing hostel seat requested from Arki block.',
        transportDetails: 'School bus stop near Sindri More crossing.',
        consentAccepted: true,
        guardianConfirmed: true,
      });
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.sections).toEqual(['HOSTEL', 'TRANSPORT']);
      }
    });

    it('rejects student sections when hostelDetails or guardianConfirmed is missing', () => {
      expect(
        unifiedEnquirySchema.safeParse({
          sections: ['HOSTEL', 'TRANSPORT'],
          parentName: 'Mohan Singh',
          phone: '9876543210',
          studentName: 'Rohan Singh',
          grade: 'Class IV',
          hostelDetails: 'Boys wing hostel.',
          transportDetails: 'Bus stop Birbanki.',
          consentAccepted: true,
          guardianConfirmed: false,
        }).success
      ).toBe(false);

      expect(
        unifiedEnquirySchema.safeParse({
          sections: ['HOSTEL'],
          parentName: 'Mohan Singh',
          phone: '9876543210',
          studentName: 'Rohan Singh',
          grade: 'Class IV',
          hostelDetails: '',
          consentAccepted: true,
          guardianConfirmed: true,
        }).success
      ).toBe(false);
    });

    it('accepts GENERAL-only enquiries without student details or guardian checkbox', () => {
      expect(
        unifiedEnquirySchema.safeParse({
          sections: ['GENERAL'],
          parentName: 'Sunita Devi',
          phone: '9876543210',
          email: 'sunita@example.com',
          subject: 'Campus Visit Time',
          message: 'When can parents visit the school office this week?',
          consentAccepted: true,
          guardianConfirmed: false,
        }).success
      ).toBe(true);
    });
  });

  describe('admin auth & MFA schemas', () => {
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

    it('enforces strong 12+ character complexity on new passwords', () => {
      expect(strongPasswordSchema.safeParse('weak1234').success).toBe(false);
      expect(strongPasswordSchema.safeParse('NoSymbolPassword2026').success).toBe(false);
      expect(strongPasswordSchema.safeParse('StrongAdmin#2026!').success).toBe(true);
    });

    it('validates MFA and reset schemas safely', () => {
      expect(
        mfaVerifySchema.safeParse({
          challengeToken: 'abcdefghijklmnopqrstuvwxyz1234',
          method: 'totp',
          code: '123456',
        }).success
      ).toBe(true);

      expect(
        resetPasswordSchema.safeParse({
          token: 'short',
          newPassword: 'StrongAdmin#2026!',
        }).success
      ).toBe(false);
    });
  });

  describe('busRouteSchema', () => {
    it('validates route data structure with omitted optional fields', () => {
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
