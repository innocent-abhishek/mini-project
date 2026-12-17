import { z } from 'zod';
import { PREDEFINED_SECURITY_QUESTIONS } from '../../../shared/constants/securityQuestions';

const passwordSchema = z
  .string()
  .min(12, 'Password must be at least 12 characters')
  .max(128, 'Password is too long')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character')
  .refine((val) => val === val.trim(), 'Password cannot have leading or trailing whitespace');

const emailSchema = z
  .string()
  .email('Invalid email address')
  .max(255, 'Email is too long')
  .transform((val) => val.trim().toLowerCase());

const urlSchema = z.string().url('Invalid URL').optional().or(z.literal(''));

const orcidSchema = z
  .string()
  .regex(/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/, 'Invalid ORCID format (e.g. 0000-0001-2345-6789)')
  .optional()
  .or(z.literal(''));

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional(),
});

export const securityQuestionItemSchema = z.object({
  question: z.string().trim().min(1, 'Question must be selected'),
  answer: z.string().trim().min(1, 'Answer is required').max(200, 'Answer cannot exceed 200 characters'),
});

export const securityQuestionsArraySchema = z
  .array(securityQuestionItemSchema)
  .length(5, 'Exactly 5 security questions must be provided')
  .refine(
    (items) => {
      const questions = items.map((i) => i.question.trim());
      const unique = new Set(questions);
      return unique.size === 5;
    },
    { message: 'All 5 selected security questions must be different' }
  )
  .refine(
    (items) => {
      return items.every((i) =>
        PREDEFINED_SECURITY_QUESTIONS.includes(i.question.trim() as any)
      );
    },
    { message: 'Selected questions must belong to the approved security questions list' }
  )
  .refine(
    (items) => items.every((i) => i.answer.trim().length > 0),
    { message: 'All five questions must have non-empty answers' }
  );

const commonRegistrationFields = {
  firstName: z.string().min(1, 'First name is required').max(100).trim(),
  lastName: z.string().min(1, 'Last name is required').max(100).trim(),
  email: emailSchema,
  phone: z.string().min(5, 'Phone number is required').max(30).trim(),
  password: passwordSchema,
  confirmPassword: z.string(),
  country: z.string().min(1, 'Country is required').max(100).trim(),
  state: z.string().min(1, 'State/region is required').max(100).trim(),
  city: z.string().min(1, 'City is required').max(100).trim(),
  organization: z.string().max(200).optional().or(z.literal('')),
  acceptTerms: z.boolean().refine((val) => val === true, 'You must accept the Terms and Conditions'),
  acceptPrivacy: z.boolean().refine((val) => val === true, 'You must accept the Privacy Policy'),
  securityQuestions: securityQuestionsArraySchema,
};

export const studentRegistrationSchema = z
  .object({
    ...commonRegistrationFields,
    role: z.literal('STUDENT'),
    universityName: z.string().min(1, 'University name is required').max(200).trim(),
    universityEmail: emailSchema.optional().or(z.literal('')),
    rollNumber: z.string().min(1, 'Roll number is required').max(100).trim(),
    department: z.string().min(1, 'Department is required').max(200).trim(),
    programme: z.enum(['DIPLOMA', 'UNDERGRADUATE', 'POSTGRADUATE', 'DOCTORAL', 'OTHER']),
    yearOfStudy: z.coerce.number().int().min(1).max(10),
    expectedGraduationYear: z.coerce.number().int().min(2020).max(new Date().getFullYear() + 20),
    areaOfInterest: z.string().max(500).optional().or(z.literal('')),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const researcherRegistrationSchema = z
  .object({
    ...commonRegistrationFields,
    role: z.literal('RESEARCHER'),
    institution: z.string().min(1, 'Institution is required').max(200).trim(),
    designation: z.enum(['RESEARCH_SCHOLAR', 'RESEARCH_ASSISTANT', 'RESEARCH_ASSOCIATE', 'FACULTY', 'INDEPENDENT_RESEARCHER', 'OTHER']),
    department: z.string().min(1, 'Department is required').max(200).trim(),
    primaryDomain: z.string().min(1, 'Primary research domain is required').max(200).trim(),
    secondaryInterests: z.array(z.string().max(200)).optional(),
    orcidId: orcidSchema,
    institutionalEmail: emailSchema.optional().or(z.literal('')),
    researchProfileUrl: urlSchema,
    highestQualification: z.string().min(1, 'Highest qualification is required').max(200).trim(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const attorneyRegistrationSchema = z
  .object({
    ...commonRegistrationFields,
    role: z.literal('ATTORNEY'),
    fullProfessionalName: z.string().min(1, 'Full professional name is required').max(200).trim(),
    jurisdiction: z.string().min(1, 'Jurisdiction is required').max(200).trim(),
    enrollmentNumber: z.string().min(1, 'Enrollment number is required').max(100).trim(),
    registrationState: z.string().min(1, 'Registration state/country is required').max(100).trim(),
    lawFirm: z.string().max(200).optional().or(z.literal('')),
    designation: z.string().min(1, 'Professional designation is required').max(200).trim(),
    yearsOfExperience: z.coerce.number().int().min(0).max(70),
    practiceAreas: z.array(z.string()).min(1, 'At least one practice area is required'),
    professionalEmail: emailSchema,
    professionalProfileUrl: urlSchema,
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const forgotPasswordQuestionsSchema = z.object({
  email: emailSchema,
});

export const verifySecurityAnswersSchema = z.object({
  email: emailSchema,
  answers: z
    .array(
      z.object({
        question: z.string().trim().min(1, 'Question is required'),
        answer: z.string().trim().min(1, 'Answer is required'),
      })
    )
    .length(5, 'Answers to all 5 security questions are required'),
});

export const updateSecurityQuestionsSchema = z.object({
  securityQuestions: securityQuestionsArraySchema,
});

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const resendVerificationSchema = z.object({
  email: emailSchema,
});
