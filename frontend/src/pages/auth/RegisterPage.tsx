import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  GraduationCap,
  FlaskConical,
  Scale,
  Eye,
  EyeOff,
  UserCheck,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Mail,
  Lock,
  Phone,
  Check,
  Plus,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Country, State, City } from 'country-state-city';
import { isValidPhoneNumber } from 'libphonenumber-js';
import AuthLayout from './AuthLayout';
import PasswordStrength from '../../components/ui/PasswordStrength';
import { apiClient } from '../../lib/apiClient';
import {
  PREDEFINED_SECURITY_QUESTIONS,
  REQUIRED_SECURITY_QUESTIONS_COUNT,
} from '../../constants/securityQuestions';

type RoleType = 'STUDENT' | 'RESEARCHER' | 'ATTORNEY';

const passwordValidation = z
  .string()
  .min(12, 'Password must be at least 12 characters long')
  .max(128, 'Password cannot exceed 128 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one digit')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character')
  .refine((val) => val === val.trim(), 'Password cannot contain leading or trailing spaces');

const orcidValidation = z
  .string()
  .regex(/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/, 'ORCID ID must follow format (e.g. 0000-0002-1825-0097)')
  .optional()
  .or(z.literal(''));

const optionalUrlValidation = z
  .string()
  .url('Must be a valid URL starting with http:// or https://')
  .optional()
  .or(z.literal(''));

const optionalEmailValidation = z
  .string()
  .email('Must be a valid email format')
  .optional()
  .or(z.literal(''));

// Role-specific field names for state resetting and unregistering
const STUDENT_FIELDS = [
  'universityName',
  'universityEmail',
  'rollNumber',
  'department',
  'programme',
  'yearOfStudy',
  'expectedGraduationYear',
] as const;

const RESEARCHER_FIELDS = [
  'institution',
  'researchDesignation',
  'researchDepartment',
  'primaryDomain',
  'orcidId',
  'institutionalEmail',
  'researchProfileUrl',
  'highestQualification',
] as const;

const ATTORNEY_FIELDS = [
  'fullProfessionalName',
  'jurisdiction',
  'enrollmentNumber',
  'registrationState',
  'lawFirm',
  'attorneyDesignation',
  'yearsOfExperience',
  'professionalEmail',
  'attorneyProfileUrl',
] as const;

// Universal Registration Schema
const registerSchema = z
  .object({
    role: z.enum(['STUDENT', 'RESEARCHER', 'ATTORNEY'], {
      required_error: 'Please choose your stakeholder role',
    }),
    firstName: z.string().trim().min(1, 'First name is required').max(100),
    lastName: z.string().trim().min(1, 'Last name is required').max(100),
    email: z
      .string()
      .trim()
      .min(1, 'Email is required')
      .email('Invalid email address')
      .transform((val) => val.toLowerCase()),
    phone: z
      .string()
      .trim()
      .min(6, 'Please enter a valid phone number with country code')
      .max(30, 'Phone number is too long')
      .refine(
        (val) => {
          if (!val) return false;
          const normalized = val.replace(/[\s-]/g, '');
          return isValidPhoneNumber(normalized) || isValidPhoneNumber(val) || /^\+[0-9]{7,18}$/.test(normalized);
        },
        'Please enter a valid phone number with country code (e.g. +91 9876543210)'
      ),
    password: passwordValidation,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    country: z.string().trim().min(1, 'Country is required').max(100),
    state: z.string().trim().min(1, 'State/Region is required').max(100),
    city: z.string().trim().min(1, 'City is required').max(100),
    organization: z.string().trim().max(200).optional(),
    acceptTerms: z.boolean().refine((val) => val === true, 'You must accept the Terms and Conditions'),
    acceptPrivacy: z.boolean().refine((val) => val === true, 'You must accept the Privacy Policy'),

    // Student fields (Area of Interest has been removed)
    universityName: z.string().optional(),
    universityEmail: optionalEmailValidation,
    rollNumber: z.string().optional(),
    department: z.string().optional(),
    programme: z.string().optional(),
    yearOfStudy: z.preprocess((v) => (v === '' || v === undefined ? undefined : Number(v)), z.number().int().min(1).max(10).optional()),
    expectedGraduationYear: z.preprocess((v) => (v === '' || v === undefined ? undefined : Number(v)), z.number().int().min(2020).max(2045).optional()),

    // Researcher fields
    institution: z.string().optional(),
    researchDesignation: z.string().optional(),
    researchDepartment: z.string().optional(),
    primaryDomain: z.string().optional(),
    orcidId: orcidValidation,
    institutionalEmail: optionalEmailValidation,
    researchProfileUrl: optionalUrlValidation,
    highestQualification: z.string().optional(),

    // Attorney fields
    fullProfessionalName: z.string().optional(),
    jurisdiction: z.string().optional(),
    enrollmentNumber: z.string().optional(),
    registrationState: z.string().optional(),
    lawFirm: z.string().optional(),
    attorneyDesignation: z.string().optional(),
    yearsOfExperience: z.preprocess((v) => (v === '' || v === undefined ? undefined : Number(v)), z.number().int().min(0).max(70).optional()),
    professionalEmail: optionalEmailValidation,
    attorneyProfileUrl: optionalUrlValidation,
  })
  .superRefine((data, ctx) => {
    // Password match check
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'Passwords do not match',
      });
    }

    // Role-specific validation
    if (data.role === 'STUDENT') {
      if (!data.universityName?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['universityName'], message: 'College/University name is required' });
      }
      if (!data.rollNumber?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['rollNumber'], message: 'Student roll/registration number is required' });
      }
      if (!data.department?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['department'], message: 'Department or discipline is required' });
      }
      if (!data.programme) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['programme'], message: 'Please select your academic programme' });
      }
      if (!data.yearOfStudy) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['yearOfStudy'], message: 'Current year of study is required' });
      }
      if (!data.expectedGraduationYear) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['expectedGraduationYear'], message: 'Expected graduation year is required' });
      }
    } else if (data.role === 'RESEARCHER') {
      if (!data.institution?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['institution'], message: 'Institution or research organization is required' });
      }
      if (!data.researchDesignation) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['researchDesignation'], message: 'Please select your research designation' });
      }
      if (!data.researchDepartment?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['researchDepartment'], message: 'Department is required' });
      }
      if (!data.primaryDomain?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['primaryDomain'], message: 'Primary research domain is required' });
      }
      if (!data.highestQualification?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['highestQualification'], message: 'Highest qualification is required' });
      }
    } else if (data.role === 'ATTORNEY') {
      if (!data.fullProfessionalName?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['fullProfessionalName'], message: 'Full professional name is required' });
      }
      if (!data.jurisdiction?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['jurisdiction'], message: 'Bar Council / Regulatory jurisdiction is required' });
      }
      if (!data.enrollmentNumber?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['enrollmentNumber'], message: 'Enrollment / Registration number is required' });
      }
      if (!data.registrationState?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['registrationState'], message: 'State or country of registration is required' });
      }
      if (!data.attorneyDesignation?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['attorneyDesignation'], message: 'Professional designation is required' });
      }
      if (data.yearsOfExperience === undefined || data.yearsOfExperience === null) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['yearsOfExperience'], message: 'Years of professional experience is required' });
      }
      if (!data.professionalEmail?.trim()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['professionalEmail'], message: 'Professional email is required' });
      }
    }
  });

type RegisterFormData = z.infer<typeof registerSchema>;

const ATTORNEY_PRACTICE_AREAS = [
  'Intellectual Property',
  'Patent Law',
  'Trademark Law',
  'Copyright',
  'Technology Law',
  'Litigation',
  'Other',
];

const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const [selectedRole, setSelectedRole] = useState<RoleType>('STUDENT');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [serverError, setServerError] = useState('');
  const [registrationSuccess, setRegistrationSuccess] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState('');

  // Attorney practice areas array
  const [selectedPracticeAreas, setSelectedPracticeAreas] = useState<string[]>([
    'Intellectual Property',
    'Patent Law',
  ]);
  // Researcher secondary interests tags
  const [secondaryInterests, setSecondaryInterests] = useState<string[]>([]);
  const [newInterestInput, setNewInterestInput] = useState('');

  // Country, State, City and Phone state
  const allCountries = Country.getAllCountries();
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>('IN');
  const [selectedStateCode, setSelectedStateCode] = useState<string>('KA');
  const [phoneCallingCode, setPhoneCallingCode] = useState<string>('+91');
  const [phoneNumberInput, setPhoneNumberInput] = useState<string>('');

  // 5 Personal Security Questions for Password Recovery
  const [securityQuestions, setSecurityQuestions] = useState<Array<{ question: string; answer: string }>>([
    { question: PREDEFINED_SECURITY_QUESTIONS[0], answer: '' },
    { question: PREDEFINED_SECURITY_QUESTIONS[1], answer: '' },
    { question: PREDEFINED_SECURITY_QUESTIONS[2], answer: '' },
    { question: PREDEFINED_SECURITY_QUESTIONS[3], answer: '' },
    { question: PREDEFINED_SECURITY_QUESTIONS[4], answer: '' },
  ]);
  const [securityQuestionsError, setSecurityQuestionsError] = useState<string>('');

  const availableStates = selectedCountryCode ? State.getStatesOfCountry(selectedCountryCode) : [];
  const availableCities =
    selectedCountryCode && selectedStateCode
      ? City.getCitiesOfState(selectedCountryCode, selectedStateCode)
      : [];

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    resetField,
    unregister,
    clearErrors,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      role: 'STUDENT',
      country: 'India',
      state: 'Karnataka',
      city: '',
      phone: '',
      acceptTerms: false,
      acceptPrivacy: false,
      yearOfStudy: 3,
      expectedGraduationYear: 2026,
      yearsOfExperience: 3,
    },
  });

  const passwordValue = watch('password', '');

  // Reset and unregister fields for a role that is being deselected
  const resetRoleSpecificFields = (roleToClear: RoleType) => {
    if (roleToClear === 'STUDENT') {
      STUDENT_FIELDS.forEach((field) => {
        resetField(field, {
          keepError: false,
          keepDirty: false,
          keepTouched: false,
          defaultValue: undefined,
        });
        unregister(field);
      });
      clearErrors(STUDENT_FIELDS as unknown as (keyof RegisterFormData)[]);
    } else if (roleToClear === 'RESEARCHER') {
      RESEARCHER_FIELDS.forEach((field) => {
        resetField(field, {
          keepError: false,
          keepDirty: false,
          keepTouched: false,
          defaultValue: undefined,
        });
        unregister(field);
      });
      clearErrors(RESEARCHER_FIELDS as unknown as (keyof RegisterFormData)[]);
      setSecondaryInterests([]);
      setNewInterestInput('');
    } else if (roleToClear === 'ATTORNEY') {
      ATTORNEY_FIELDS.forEach((field) => {
        resetField(field, {
          keepError: false,
          keepDirty: false,
          keepTouched: false,
          defaultValue: undefined,
        });
        unregister(field);
      });
      clearErrors(ATTORNEY_FIELDS as unknown as (keyof RegisterFormData)[]);
      setSelectedPracticeAreas(['Intellectual Property', 'Patent Law']);
    }
  };

  const handleRoleChange = (newRole: RoleType) => {
    if (newRole === selectedRole) return;

    // Clear previously selected role's fields
    resetRoleSpecificFields(selectedRole);

    // Also clear other inactive roles to guarantee isolation
    const otherRoles: RoleType[] = (['STUDENT', 'RESEARCHER', 'ATTORNEY'] as RoleType[]).filter(
      (r) => r !== newRole
    );
    otherRoles.forEach((r) => resetRoleSpecificFields(r));

    setSelectedRole(newRole);
    setValue('role', newRole, { shouldValidate: false, shouldDirty: true });
    setServerError('');
  };

  const handleCountryChange = (isoCode: string) => {
    setSelectedCountryCode(isoCode);
    setSelectedStateCode('');
    const countryObj = Country.getCountryByCode(isoCode);
    const countryName = countryObj?.name || '';
    setValue('country', countryName, { shouldValidate: true });
    setValue('state', '', { shouldValidate: true });
    setValue('city', '', { shouldValidate: true });

    if (countryObj?.phonecode) {
      const code = `+${countryObj.phonecode}`;
      setPhoneCallingCode(code);
      if (phoneNumberInput) {
        setValue('phone', `${code} ${phoneNumberInput}`.trim(), { shouldValidate: true });
      }
    }
  };

  const handleStateChange = (stateIsoOrName: string) => {
    setSelectedStateCode(stateIsoOrName);
    const stateObj = availableStates.find((s) => s.isoCode === stateIsoOrName);
    const stateName = stateObj?.name || stateIsoOrName;
    setValue('state', stateName, { shouldValidate: true });
    setValue('city', '', { shouldValidate: true });
  };

  const handlePhoneChange = (nationalNumber: string) => {
    const cleaned = nationalNumber.replace(/[^\d\s-]/g, '');
    setPhoneNumberInput(cleaned);
    const fullPhone = cleaned ? `${phoneCallingCode} ${cleaned}`.trim() : '';
    setValue('phone', fullPhone, { shouldValidate: true });
  };

  const handleCallingCodeChange = (code: string) => {
    setPhoneCallingCode(code);
    const fullPhone = phoneNumberInput ? `${code} ${phoneNumberInput}`.trim() : '';
    setValue('phone', fullPhone, { shouldValidate: true });
  };

  const togglePracticeArea = (area: string) => {
    if (selectedPracticeAreas.includes(area)) {
      if (selectedPracticeAreas.length > 1) {
        setSelectedPracticeAreas(selectedPracticeAreas.filter((a) => a !== area));
      } else {
        toast.error('At least one practice area is required');
      }
    } else {
      setSelectedPracticeAreas([...selectedPracticeAreas, area]);
    }
  };

  const addSecondaryInterest = () => {
    const trimmed = newInterestInput.trim();
    if (trimmed && !secondaryInterests.includes(trimmed)) {
      setSecondaryInterests([...secondaryInterests, trimmed]);
      setNewInterestInput('');
    }
  };

  const removeSecondaryInterest = (interest: string) => {
    setSecondaryInterests(secondaryInterests.filter((i) => i !== interest));
  };

  const onSubmit = async (data: RegisterFormData) => {
    setIsLoading(true);
    setServerError('');
    setSecurityQuestionsError('');

    // Validate all 5 security questions
    const chosenQuestions = securityQuestions.map((sq) => sq.question.trim());
    if (new Set(chosenQuestions).size !== REQUIRED_SECURITY_QUESTIONS_COUNT) {
      setSecurityQuestionsError('All 5 selected security questions must be different.');
      setIsLoading(false);
      return;
    }
    const allAnswered = securityQuestions.every((sq) => sq.answer.trim().length > 0);
    if (!allAnswered) {
      setSecurityQuestionsError('Please provide an answer for all 5 security questions.');
      setIsLoading(false);
      return;
    }

    try {
      // Build strictly isolated payload without cross-role pollution
      const commonPayload = {
        role: data.role,
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        email: data.email.trim().toLowerCase(),
        phone: data.phone.trim(),
        password: data.password,
        confirmPassword: data.confirmPassword,
        country: data.country.trim(),
        state: data.state.trim(),
        city: data.city.trim(),
        organization: data.organization?.trim() || undefined,
        acceptTerms: data.acceptTerms,
        acceptPrivacy: data.acceptPrivacy,
        securityQuestions: securityQuestions.map((sq) => ({
          question: sq.question.trim(),
          answer: sq.answer.trim(),
        })),
      };

      let payload: Record<string, any>;

      if (data.role === 'STUDENT') {
        payload = {
          ...commonPayload,
          universityName: data.universityName?.trim(),
          universityEmail: data.universityEmail?.trim() || undefined,
          rollNumber: data.rollNumber?.trim(),
          department: data.department?.trim(),
          programme: data.programme,
          yearOfStudy: Number(data.yearOfStudy),
          expectedGraduationYear: Number(data.expectedGraduationYear),
        };
      } else if (data.role === 'RESEARCHER') {
        payload = {
          ...commonPayload,
          institution: data.institution?.trim(),
          designation: data.researchDesignation,
          department: data.researchDepartment?.trim(),
          primaryDomain: data.primaryDomain?.trim(),
          secondaryInterests: secondaryInterests.length > 0 ? secondaryInterests : undefined,
          orcidId: data.orcidId?.trim() || undefined,
          institutionalEmail: data.institutionalEmail?.trim() || undefined,
          researchProfileUrl: data.researchProfileUrl?.trim() || undefined,
          highestQualification: data.highestQualification?.trim(),
        };
      } else if (data.role === 'ATTORNEY') {
        payload = {
          ...commonPayload,
          fullProfessionalName: data.fullProfessionalName?.trim(),
          jurisdiction: data.jurisdiction?.trim(),
          enrollmentNumber: data.enrollmentNumber?.trim(),
          registrationState: data.registrationState?.trim(),
          lawFirm: data.lawFirm?.trim() || undefined,
          designation: data.attorneyDesignation?.trim(),
          yearsOfExperience: Number(data.yearsOfExperience),
          practiceAreas: selectedPracticeAreas,
          professionalEmail: data.professionalEmail?.trim(),
          professionalProfileUrl: data.attorneyProfileUrl?.trim() || undefined,
        };
      } else {
        throw new Error('Invalid role specified');
      }

      const response = await apiClient.post('/auth/register', payload);

      if (response.data.success) {
        setRegisteredEmail(data.email);
        setRegistrationSuccess(true);
        toast.success('Registration successful!');
      }
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        err.message ||
        'Registration failed. Please check the form and try again.';
      setServerError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  if (registrationSuccess) {
    return (
      <AuthLayout
        title="Check Your Inbox"
        subtitle="Verify your email to activate your PatentFind account"
        badge="Registration Complete"
        layout="centered"
        maxWidthClass="max-w-xl"
      >
        <div className="text-center py-4 space-y-6 animate-fade-in">
          <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/40 rounded-full flex items-center justify-center mx-auto text-emerald-600 dark:text-emerald-400 shadow-inner">
            <Mail size={32} />
          </div>

          <div className="space-y-2">
            <h3 className="text-xl font-bold text-[var(--color-text-primary)]">
              Verification Link Sent
            </h3>
            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed max-w-sm mx-auto">
              We have dispatched a secure activation link to{' '}
              <strong className="text-[var(--color-text-primary)]">{registeredEmail}</strong>.
              Please click the link in your email within 24 hours to activate your account.
            </p>
          </div>

          <div className="p-4 bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/50 rounded-xl text-left text-xs text-blue-800 dark:text-blue-300 space-y-2">
            <p className="font-semibold flex items-center gap-1.5">
              <CheckCircle2 size={15} className="text-blue-600 dark:text-blue-400" />
              What happens next?
            </p>
            <ul className="list-disc pl-5 space-y-1 text-blue-700/80 dark:text-blue-300/80">
              <li>Open your email inbox and click &ldquo;Verify Email Address&rdquo;.</li>
              <li>Once verified, your account status transitions to <strong>Active</strong>.</li>
              <li>You can then log in and access PatentFind.</li>
            </ul>
          </div>

          <div className="pt-2">
            <Link
              to="/login"
              className="btn-primary w-full inline-flex items-center justify-center gap-2 text-sm h-11"
            >
              Proceed to Sign In <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create Your Account"
      subtitle="Select your stakeholder role and provide your academic or professional credentials"
      badge="Join PatentFind"
      layout="centered"
      maxWidthClass="max-w-[1100px]"
    >
      {serverError && (
        <div className="mb-6 p-4 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/60 rounded-xl flex items-start gap-3 animate-fade-in">
          <AlertCircle size={18} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <p className="text-xs text-red-700 dark:text-red-300 font-medium leading-relaxed">
            {serverError}
          </p>
        </div>
      )}

      {/* Step 1: Role Selection Cards */}
      <div className="mb-8">
        <label className="block text-xs font-semibold text-[var(--color-text-primary)] uppercase tracking-wider mb-3">
          Step 1: Select Your Stakeholder Role <span className="text-red-500 font-bold">*</span>
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Student */}
          <button
            type="button"
            onClick={() => handleRoleChange('STUDENT')}
            className={`flex flex-col items-center justify-center p-4 sm:p-5 rounded-xl border text-center transition-all ${
              selectedRole === 'STUDENT'
                ? 'bg-blue-600 text-white border-blue-600 shadow-md ring-2 ring-blue-500/30 scale-[1.01]'
                : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-sm'
            }`}
          >
            <GraduationCap size={26} className="mb-2" />
            <span className="text-sm font-bold">Student</span>
            <span className="text-xs opacity-80 mt-0.5">Academic learner &amp; scholars</span>
          </button>

          {/* Researcher */}
          <button
            type="button"
            onClick={() => handleRoleChange('RESEARCHER')}
            className={`flex flex-col items-center justify-center p-4 sm:p-5 rounded-xl border text-center transition-all ${
              selectedRole === 'RESEARCHER'
                ? 'bg-blue-600 text-white border-blue-600 shadow-md ring-2 ring-blue-500/30 scale-[1.01]'
                : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-sm'
            }`}
          >
            <FlaskConical size={26} className="mb-2" />
            <span className="text-sm font-bold">Researcher</span>
            <span className="text-xs opacity-80 mt-0.5">Domain researcher &amp; faculty</span>
          </button>

          {/* Attorney */}
          <button
            type="button"
            onClick={() => handleRoleChange('ATTORNEY')}
            className={`flex flex-col items-center justify-center p-4 sm:p-5 rounded-xl border text-center transition-all ${
              selectedRole === 'ATTORNEY'
                ? 'bg-blue-600 text-white border-blue-600 shadow-md ring-2 ring-blue-500/30 scale-[1.01]'
                : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-blue-400 dark:hover:border-blue-500 hover:shadow-sm'
            }`}
          >
            <Scale size={26} className="mb-2" />
            <span className="text-sm font-bold">Attorney</span>
            <span className="text-xs opacity-80 mt-0.5">Bar registered IP counsel</span>
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
        <input type="hidden" {...register('role')} value={selectedRole} />

        {/* Step 2: Basic Account Information */}
        <div className="pt-2 pb-2 border-b border-[var(--color-border)] flex items-center justify-between mb-2">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shadow-sm">
              2
            </span>
            <span className="text-sm font-bold text-[var(--color-text-primary)] uppercase tracking-wider">
              Basic Account Information
            </span>
          </div>
          <span className="text-xs text-[var(--color-text-secondary)]">
            <span className="text-red-500 font-bold">*</span> Required fields
          </span>
        </div>

        {/* Account Info Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* First Name */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
              First Name <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              {...register('firstName')}
              type="text"
              placeholder="e.g. Aarav"
              disabled={isLoading}
              className={`input-field h-11 text-sm ${errors.firstName ? 'border-red-500' : ''}`}
            />
            {errors.firstName && <p className="text-xs text-red-500 mt-1">{errors.firstName.message}</p>}
          </div>

          {/* Last Name */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
              Last Name <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              {...register('lastName')}
              type="text"
              placeholder="e.g. Sharma"
              disabled={isLoading}
              className={`input-field h-11 text-sm ${errors.lastName ? 'border-red-500' : ''}`}
            />
            {errors.lastName && <p className="text-xs text-red-500 mt-1">{errors.lastName.message}</p>}
          </div>

          {/* Email */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                Primary Email <span className="text-red-500 font-bold">*</span>
              </label>
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                Gmail &amp; all domains accepted
              </span>
            </div>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                <Mail size={16} />
              </div>
              <input
                {...register('email')}
                type="email"
                placeholder="yourname@gmail.com"
                disabled={isLoading}
                className={`input-field h-11 pl-10 text-sm ${errors.email ? 'border-red-500' : ''}`}
              />
            </div>
            {errors.email && <p className="text-xs text-red-500 mt-1">{errors.email.message}</p>}
          </div>

          {/* Phone Number */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
              Phone Number <span className="text-red-500 font-bold">*</span>
            </label>
            <div className="flex gap-2">
              <select
                value={phoneCallingCode}
                onChange={(e) => handleCallingCodeChange(e.target.value)}
                disabled={isLoading}
                className="input-field h-11 text-xs w-32 px-2 font-mono shrink-0"
                aria-label="Country calling code"
              >
                {allCountries.map((c) => (
                  <option key={c.isoCode} value={`+${c.phonecode}`}>
                    {c.flag} +{c.phonecode} ({c.isoCode})
                  </option>
                ))}
              </select>

              <div className="relative flex-1">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                  <Phone size={16} />
                </div>
                <input
                  type="tel"
                  value={phoneNumberInput}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  placeholder="9876543210"
                  disabled={isLoading}
                  className={`input-field h-11 pl-10 text-sm ${errors.phone ? 'border-red-500' : ''}`}
                />
              </div>
            </div>
            <input type="hidden" {...register('phone')} />
            {errors.phone && <p className="text-xs text-red-500 mt-1">{errors.phone.message}</p>}
          </div>

          {/* Country */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
              Country <span className="text-red-500 font-bold">*</span>
            </label>
            <select
              value={selectedCountryCode}
              onChange={(e) => handleCountryChange(e.target.value)}
              disabled={isLoading}
              className={`input-field h-11 text-sm ${errors.country ? 'border-red-500' : ''}`}
            >
              <option value="">Select Country</option>
              {allCountries.map((c) => (
                <option key={c.isoCode} value={c.isoCode}>
                  {c.flag} {c.name}
                </option>
              ))}
            </select>
            <input type="hidden" {...register('country')} />
            {errors.country && <p className="text-xs text-red-500 mt-1">{errors.country.message}</p>}
          </div>

          {/* State / Region */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
              State / Region <span className="text-red-500 font-bold">*</span>
            </label>
            {availableStates.length > 0 ? (
              <select
                value={selectedStateCode}
                onChange={(e) => handleStateChange(e.target.value)}
                disabled={isLoading}
                className={`input-field h-11 text-sm ${errors.state ? 'border-red-500' : ''}`}
              >
                <option value="">Select State / Region</option>
                {availableStates.map((s) => (
                  <option key={s.isoCode} value={s.isoCode}>
                    {s.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                {...register('state')}
                type="text"
                placeholder="Enter state or region"
                disabled={isLoading}
                className={`input-field h-11 text-sm ${errors.state ? 'border-red-500' : ''}`}
              />
            )}
            <input type="hidden" {...register('state')} />
            {errors.state && <p className="text-xs text-red-500 mt-1">{errors.state.message}</p>}
          </div>

          {/* City */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
              City <span className="text-red-500 font-bold">*</span>
            </label>
            <input
              {...register('city')}
              list="cities-datalist"
              type="text"
              placeholder={availableCities.length > 0 ? 'Select or type city' : 'e.g. Hubballi'}
              disabled={isLoading}
              className={`input-field h-11 text-sm ${errors.city ? 'border-red-500' : ''}`}
            />
            {availableCities.length > 0 && (
              <datalist id="cities-datalist">
                {availableCities.slice(0, 150).map((city) => (
                  <option key={city.name} value={city.name} />
                ))}
              </datalist>
            )}
            {errors.city && <p className="text-xs text-red-500 mt-1">{errors.city.message}</p>}
          </div>

          {/* Organization / Company */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
              Organization / Institution / Firm <span className="text-gray-400 font-normal ml-1">(Optional)</span>
            </label>
            <input
              {...register('organization')}
              type="text"
              placeholder="e.g. Research Lab, Corporation, or Law Firm"
              disabled={isLoading}
              className="input-field h-11 text-sm"
            />
          </div>

          {/* Password */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
              Password <span className="text-red-500 font-bold">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                <Lock size={16} />
              </div>
              <input
                {...register('password')}
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Min 12 characters (uppercase, lowercase, number, symbol)"
                disabled={isLoading}
                className={`input-field h-11 pl-10 pr-10 text-sm ${errors.password ? 'border-red-500' : ''}`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {errors.password && <p className="text-xs text-red-500 mt-1">{errors.password.message}</p>}
          </div>

          {/* Confirm Password */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
              Confirm Password <span className="text-red-500 font-bold">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                <Lock size={16} />
              </div>
              <input
                {...register('confirmPassword')}
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Re-enter your password"
                disabled={isLoading}
                className={`input-field h-11 pl-10 pr-10 text-sm ${errors.confirmPassword ? 'border-red-500' : ''}`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                aria-label="Toggle confirm password visibility"
              >
                {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {errors.confirmPassword && (
              <p className="text-xs text-red-500 mt-1">{errors.confirmPassword.message}</p>
            )}
          </div>

          {/* Password Strength Meter (Span 2 columns) */}
          <div className="col-span-1 md:col-span-2 pt-1">
            <PasswordStrength password={passwordValue} />
          </div>
        </div>

        {/* Step 3: Role-Specific Details Header */}
        <div className="pt-6 pb-2 border-b border-[var(--color-border)] flex items-center justify-between mb-2">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center shadow-sm">
              3
            </span>
            <span className="text-sm font-bold text-[var(--color-text-primary)] uppercase tracking-wider">
              {selectedRole === 'STUDENT'
                ? 'Student & Academic Credentials'
                : selectedRole === 'RESEARCHER'
                ? 'Researcher & Domain Credentials'
                : 'Attorney & Bar Credentials'}
            </span>
          </div>
          <span className="text-xs font-semibold px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
            {selectedRole}
          </span>
        </div>

        {/* Keyed container guarantees clean DOM unmounting/remounting on role changes */}
        <div key={selectedRole} className="space-y-5 animate-fade-in">
          {/* ===================== STUDENT FORM ===================== */}
          {selectedRole === 'STUDENT' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* College / University Name */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  College / University Name <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  {...register('universityName')}
                  type="text"
                  placeholder="e.g. KLE Technological University"
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.universityName ? 'border-red-500' : ''}`}
                />
                {errors.universityName && (
                  <p className="text-xs text-red-500 mt-1">{errors.universityName.message}</p>
                )}
              </div>

              {/* University / Personal Email */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Academic or Personal Email{' '}
                  <span className="text-gray-400 font-normal ml-1">(Optional — Gmail accepted)</span>
                </label>
                <input
                  {...register('universityEmail')}
                  type="email"
                  placeholder="student@gmail.com or university email"
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.universityEmail ? 'border-red-500' : ''}`}
                />
                {errors.universityEmail && (
                  <p className="text-xs text-red-500 mt-1">{errors.universityEmail.message}</p>
                )}
              </div>

              {/* Student Roll / Registration No. */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Student Roll / Registration No. <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  {...register('rollNumber')}
                  type="text"
                  placeholder="e.g. 01FE21BCS045"
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.rollNumber ? 'border-red-500' : ''}`}
                />
                {errors.rollNumber && (
                  <p className="text-xs text-red-500 mt-1">{errors.rollNumber.message}</p>
                )}
              </div>

              {/* Department / Branch */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Department / Branch <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  {...register('department')}
                  type="text"
                  placeholder="e.g. Computer Science & Engineering"
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.department ? 'border-red-500' : ''}`}
                />
                {errors.department && (
                  <p className="text-xs text-red-500 mt-1">{errors.department.message}</p>
                )}
              </div>

              {/* Academic Programme */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Academic Programme <span className="text-red-500 font-bold">*</span>
                </label>
                <select
                  {...register('programme')}
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.programme ? 'border-red-500' : ''}`}
                >
                  <option value="">Select Programme</option>
                  <option value="DIPLOMA">Diploma</option>
                  <option value="UNDERGRADUATE">Undergraduate (B.Tech / B.E / B.S)</option>
                  <option value="POSTGRADUATE">Postgraduate (M.Tech / M.S / MBA)</option>
                  <option value="DOCTORAL">Doctoral (Ph.D)</option>
                  <option value="OTHER">Other</option>
                </select>
                {errors.programme && (
                  <p className="text-xs text-red-500 mt-1">{errors.programme.message}</p>
                )}
              </div>

              {/* Year of Study & Expected Graduation Year (Subgrid) */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                    Year of Study <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    {...register('yearOfStudy')}
                    type="number"
                    min={1}
                    max={10}
                    placeholder="3"
                    disabled={isLoading}
                    className={`input-field h-11 text-sm ${errors.yearOfStudy ? 'border-red-500' : ''}`}
                  />
                  {errors.yearOfStudy && (
                    <p className="text-xs text-red-500 mt-1">{errors.yearOfStudy.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                    Graduation Year <span className="text-red-500 font-bold">*</span>
                  </label>
                  <input
                    {...register('expectedGraduationYear')}
                    type="number"
                    min={2020}
                    max={2045}
                    placeholder="2026"
                    disabled={isLoading}
                    className={`input-field h-11 text-sm ${errors.expectedGraduationYear ? 'border-red-500' : ''}`}
                  />
                  {errors.expectedGraduationYear && (
                    <p className="text-xs text-red-500 mt-1">
                      {errors.expectedGraduationYear.message}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ===================== RESEARCHER FORM ===================== */}
          {selectedRole === 'RESEARCHER' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Institution / Research Org */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Institution / Research Org <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  {...register('institution')}
                  type="text"
                  placeholder="e.g. Indian Institute of Science (IISc)"
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.institution ? 'border-red-500' : ''}`}
                />
                {errors.institution && (
                  <p className="text-xs text-red-500 mt-1">{errors.institution.message}</p>
                )}
              </div>

              {/* Research Designation */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Research Designation <span className="text-red-500 font-bold">*</span>
                </label>
                <select
                  {...register('researchDesignation')}
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.researchDesignation ? 'border-red-500' : ''}`}
                >
                  <option value="">Select Designation</option>
                  <option value="RESEARCH_SCHOLAR">Research Scholar / PhD Fellow</option>
                  <option value="RESEARCH_ASSISTANT">Research Assistant</option>
                  <option value="RESEARCH_ASSOCIATE">Research Associate / Postdoc</option>
                  <option value="FACULTY">Faculty / Professor</option>
                  <option value="INDEPENDENT_RESEARCHER">Independent Researcher</option>
                  <option value="OTHER">Other Research Specialist</option>
                </select>
                {errors.researchDesignation && (
                  <p className="text-xs text-red-500 mt-1">{errors.researchDesignation.message}</p>
                )}
              </div>

              {/* Department */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Department <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  {...register('researchDepartment')}
                  type="text"
                  placeholder="e.g. Electronic Systems Engineering"
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.researchDepartment ? 'border-red-500' : ''}`}
                />
                {errors.researchDepartment && (
                  <p className="text-xs text-red-500 mt-1">{errors.researchDepartment.message}</p>
                )}
              </div>

              {/* Primary Research Domain */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Primary Research Domain <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  {...register('primaryDomain')}
                  type="text"
                  placeholder="e.g. Semiconductor Nanotechnology"
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.primaryDomain ? 'border-red-500' : ''}`}
                />
                {errors.primaryDomain && (
                  <p className="text-xs text-red-500 mt-1">{errors.primaryDomain.message}</p>
                )}
              </div>

              {/* Highest Qualification */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Highest Qualification <span className="text-red-500 font-bold">*</span>
                </label>
                <select
                  {...register('highestQualification')}
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.highestQualification ? 'border-red-500' : ''}`}
                >
                  <option value="">Select Qualification</option>
                  <option value="Ph.D. / Doctorate">Ph.D. / Doctorate</option>
                  <option value="Post-Doctoral Fellow">Post-Doctoral Fellow</option>
                  <option value="Master of Science (M.S. / M.Sc.)">Master of Science (M.S. / M.Sc.)</option>
                  <option value="Master of Technology (M.Tech / M.E.)">Master of Technology (M.Tech / M.E.)</option>
                  <option value="Bachelor of Engineering / Technology (B.E. / B.Tech)">Bachelor of Engineering / Technology (B.E. / B.Tech)</option>
                  <option value="Bachelor of Science (B.S. / B.Sc.)">Bachelor of Science (B.S. / B.Sc.)</option>
                  <option value="MD / Medical Doctorate">MD / Medical Doctorate</option>
                  <option value="Other Higher Degree">Other Higher Degree</option>
                </select>
                {errors.highestQualification && (
                  <p className="text-xs text-red-500 mt-1">{errors.highestQualification.message}</p>
                )}
              </div>

              {/* ORCID ID */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  ORCID ID <span className="text-gray-400 font-normal ml-1">(Optional, e.g. 0000-0002-1825-0097)</span>
                </label>
                <input
                  {...register('orcidId')}
                  type="text"
                  placeholder="0000-0002-1825-0097"
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.orcidId ? 'border-red-500' : ''}`}
                />
                {errors.orcidId && <p className="text-xs text-red-500 mt-1">{errors.orcidId.message}</p>}
              </div>

              {/* Institutional Email */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Institutional or Contact Email{' '}
                  <span className="text-gray-400 font-normal ml-1">(Optional — Gmail accepted)</span>
                </label>
                <input
                  {...register('institutionalEmail')}
                  type="email"
                  placeholder="researcher@gmail.com or institution email"
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.institutionalEmail ? 'border-red-500' : ''}`}
                />
                {errors.institutionalEmail && (
                  <p className="text-xs text-red-500 mt-1">{errors.institutionalEmail.message}</p>
                )}
              </div>

              {/* Research Profile Link */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Research Profile Link <span className="text-gray-400 font-normal ml-1">(Optional)</span>
                </label>
                <input
                  {...register('researchProfileUrl')}
                  type="url"
                  placeholder="https://scholar.google.com/citations?..."
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.researchProfileUrl ? 'border-red-500' : ''}`}
                />
                {errors.researchProfileUrl && (
                  <p className="text-xs text-red-500 mt-1">{errors.researchProfileUrl.message}</p>
                )}
              </div>

              {/* Secondary Interests (Full Width) */}
              <div className="col-span-1 md:col-span-2 space-y-2 pt-1">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Secondary Research Interests <span className="text-gray-400 font-normal ml-1">(Optional tags)</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newInterestInput}
                    onChange={(e) => setNewInterestInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSecondaryInterest();
                      }
                    }}
                    placeholder="Type a research domain or keyword and click Add Tag"
                    disabled={isLoading}
                    className="input-field h-11 text-sm flex-1"
                  />
                  <button
                    type="button"
                    onClick={addSecondaryInterest}
                    disabled={!newInterestInput.trim()}
                    className="px-5 h-11 bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 rounded-lg text-xs font-semibold border border-blue-200 dark:border-blue-700 flex items-center gap-1.5 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition disabled:opacity-50"
                  >
                    <Plus size={15} /> Add Tag
                  </button>
                </div>

                {secondaryInterests.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {secondaryInterests.map((interest) => (
                      <span
                        key={interest}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 text-xs text-blue-700 dark:text-blue-300 font-medium"
                      >
                        {interest}
                        <button
                          type="button"
                          onClick={() => removeSecondaryInterest(interest)}
                          className="hover:text-red-500 transition-colors"
                          aria-label={`Remove ${interest}`}
                        >
                          <X size={13} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ===================== ATTORNEY FORM ===================== */}
          {selectedRole === 'ATTORNEY' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Full Professional Name */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Full Professional Name <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  {...register('fullProfessionalName')}
                  type="text"
                  placeholder="e.g. Adv. Priya Sharma / Attorney Johnathan Miller"
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.fullProfessionalName ? 'border-red-500' : ''}`}
                />
                {errors.fullProfessionalName && (
                  <p className="text-xs text-red-500 mt-1">{errors.fullProfessionalName.message}</p>
                )}
              </div>

              {/* Professional Designation */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Professional Designation <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  {...register('attorneyDesignation')}
                  type="text"
                  placeholder="e.g. Registered Patent Agent, Partner, Senior Counsel"
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.attorneyDesignation ? 'border-red-500' : ''}`}
                />
                {errors.attorneyDesignation && (
                  <p className="text-xs text-red-500 mt-1">{errors.attorneyDesignation.message}</p>
                )}
              </div>

              {/* Bar Council / Regulatory Jurisdiction */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Bar Council / Regulatory Jurisdiction <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  {...register('jurisdiction')}
                  type="text"
                  placeholder="e.g. Bar Council of India, USPTO, EPO, UK SRA"
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.jurisdiction ? 'border-red-500' : ''}`}
                />
                {errors.jurisdiction && (
                  <p className="text-xs text-red-500 mt-1">{errors.jurisdiction.message}</p>
                )}
              </div>

              {/* Enrollment / Registration Number */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Enrollment / Registration Number <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  {...register('enrollmentNumber')}
                  type="text"
                  placeholder="e.g. KAR/1234/2018 or Reg #45210"
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.enrollmentNumber ? 'border-red-500' : ''}`}
                />
                {errors.enrollmentNumber && (
                  <p className="text-xs text-red-500 mt-1">{errors.enrollmentNumber.message}</p>
                )}
              </div>

              {/* State / Country of Registration */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  State / Country of Registration <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  {...register('registrationState')}
                  type="text"
                  placeholder="e.g. Karnataka, India / California, USA"
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.registrationState ? 'border-red-500' : ''}`}
                />
                {errors.registrationState && (
                  <p className="text-xs text-red-500 mt-1">{errors.registrationState.message}</p>
                )}
              </div>

              {/* Law Firm / Legal Organization */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Law Firm / Legal Organization{' '}
                  <span className="text-gray-400 font-normal ml-1">(Optional)</span>
                </label>
                <input
                  {...register('lawFirm')}
                  type="text"
                  placeholder="e.g. Global IP Associates"
                  disabled={isLoading}
                  className="input-field h-11 text-sm"
                />
              </div>

              {/* Years of Professional Experience */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Years of Professional Experience <span className="text-red-500 font-bold">*</span>
                </label>
                <input
                  {...register('yearsOfExperience')}
                  type="number"
                  min={0}
                  max={70}
                  placeholder="5"
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.yearsOfExperience ? 'border-red-500' : ''}`}
                />
                {errors.yearsOfExperience && (
                  <p className="text-xs text-red-500 mt-1">{errors.yearsOfExperience.message}</p>
                )}
              </div>

              {/* Professional / Contact Email */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Professional or Contact Email <span className="text-red-500 font-bold">*</span>{' '}
                  <span className="text-gray-400 font-normal ml-1">(Gmail or firm email accepted)</span>
                </label>
                <input
                  {...register('professionalEmail')}
                  type="email"
                  placeholder="attorney@gmail.com or counsel@lawfirm.com"
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.professionalEmail ? 'border-red-500' : ''}`}
                />
                {errors.professionalEmail && (
                  <p className="text-xs text-red-500 mt-1">{errors.professionalEmail.message}</p>
                )}
              </div>

              {/* Professional Profile Link (Span 2 columns) */}
              <div className="col-span-1 md:col-span-2 space-y-1.5">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Professional Profile Link{' '}
                  <span className="text-gray-400 font-normal ml-1">(Optional, e.g. LinkedIn or firm biography)</span>
                </label>
                <input
                  {...register('attorneyProfileUrl')}
                  type="url"
                  placeholder="https://linkedin.com/in/..."
                  disabled={isLoading}
                  className={`input-field h-11 text-sm ${errors.attorneyProfileUrl ? 'border-red-500' : ''}`}
                />
                {errors.attorneyProfileUrl && (
                  <p className="text-xs text-red-500 mt-1">{errors.attorneyProfileUrl.message}</p>
                )}
              </div>

              {/* Areas of Practice (Full Width) */}
              <div className="col-span-1 md:col-span-2 space-y-2 pt-1">
                <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                  Areas of Practice <span className="text-red-500 font-bold">* (Select at least one)</span>
                </label>
                <div className="flex flex-wrap gap-2.5">
                  {ATTORNEY_PRACTICE_AREAS.map((area) => {
                    const isSelected = selectedPracticeAreas.includes(area);
                    return (
                      <button
                        key={area}
                        type="button"
                        onClick={() => togglePracticeArea(area)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                          isSelected
                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                            : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-blue-400 dark:hover:border-blue-600'
                        }`}
                      >
                        {isSelected && <Check size={13} />}
                        <span>{area}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Step 4: Security Questions for Password Recovery */}
        <div className="pt-6 border-t border-[var(--color-border)] space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--color-text-primary)] uppercase tracking-wider flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-xs flex items-center justify-center font-bold">
                4
              </span>
              Step 4: Configure 5 Security Questions
            </h3>
            <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 rounded-md border border-blue-200 dark:border-blue-800">
              Required for Password Recovery
            </span>
          </div>

          <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
            Select five different personal questions from the predefined list below. You will be required to answer these questions if you ever need to reset your password without email/SMTP verification.
          </p>

          {securityQuestionsError && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
              <AlertCircle size={15} className="flex-shrink-0" />
              <span>{securityQuestionsError}</span>
            </div>
          )}

          <div className="space-y-4">
            {securityQuestions.map((sq, idx) => {
              const otherQuestions = securityQuestions
                .filter((_, i) => i !== idx)
                .map((item) => item.question);

              return (
                <div
                  key={idx}
                  className="p-3.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[var(--color-text-primary)] flex items-center gap-1.5">
                      <span className="text-blue-600 dark:text-blue-400">#{idx + 1}</span> Question
                    </label>
                  </div>

                  <select
                    value={sq.question}
                    onChange={(e) => {
                      const updated = [...securityQuestions];
                      updated[idx].question = e.target.value;
                      setSecurityQuestions(updated);
                      setSecurityQuestionsError('');
                    }}
                    disabled={isLoading}
                    className="input-field text-xs sm:text-sm h-10 w-full"
                  >
                    {PREDEFINED_SECURITY_QUESTIONS.map((q) => {
                      const isChosenElsewhere = otherQuestions.includes(q);
                      return (
                        <option key={q} value={q} disabled={isChosenElsewhere}>
                          {q} {isChosenElsewhere ? '(already selected)' : ''}
                        </option>
                      );
                    })}
                  </select>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-[var(--color-text-secondary)]">
                      Answer to Question #{idx + 1} <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={sq.answer}
                      onChange={(e) => {
                        const updated = [...securityQuestions];
                        updated[idx].answer = e.target.value;
                        setSecurityQuestions(updated);
                        setSecurityQuestionsError('');
                      }}
                      placeholder={`Enter your answer for question #${idx + 1} (case-insensitive)`}
                      disabled={isLoading}
                      className="input-field text-xs sm:text-sm h-10 w-full"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Step 5: Legal Consent & Submit */}
        <div className="pt-6 border-t border-[var(--color-border)] space-y-3">
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              {...register('acceptTerms')}
              type="checkbox"
              disabled={isLoading}
              className="w-4 h-4 mt-0.5 text-blue-600 border-[var(--color-border)] rounded focus:ring-blue-500"
            />
            <span className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
              I agree to the{' '}
              <Link
                to="/terms"
                target="_blank"
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Terms of Service
              </Link>{' '}
              and certify that all provided stakeholder credentials are accurate.
            </span>
          </label>
          {errors.acceptTerms && <p className="text-xs text-red-500">{errors.acceptTerms.message}</p>}

          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              {...register('acceptPrivacy')}
              type="checkbox"
              disabled={isLoading}
              className="w-4 h-4 mt-0.5 text-blue-600 border-[var(--color-border)] rounded focus:ring-blue-500"
            />
            <span className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
              I have read and consent to the{' '}
              <Link
                to="/privacy-policy"
                target="_blank"
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Privacy Policy
              </Link>{' '}
              regarding data handling and verification protocols.
            </span>
          </label>
          {errors.acceptPrivacy && <p className="text-xs text-red-500">{errors.acceptPrivacy.message}</p>}
        </div>

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isLoading}
          className="btn-primary w-full h-12 flex items-center justify-center gap-2 mt-6 text-sm sm:text-base font-semibold shadow-md hover:shadow-lg transition-all"
        >
          {isLoading ? (
            <>
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span>Creating your account...</span>
            </>
          ) : (
            <>
              <UserCheck size={18} />
              <span>
                Complete Registration (
                {selectedRole === 'STUDENT'
                  ? 'Student'
                  : selectedRole === 'RESEARCHER'
                  ? 'Researcher'
                  : 'Attorney'}
                )
              </span>
            </>
          )}
        </button>
      </form>

      {/* Link to login */}
      <div className="mt-8 pt-6 border-t border-[var(--color-border)] text-center">
        <p className="text-xs text-[var(--color-text-secondary)]">
          Already registered on PatentFind?{' '}
          <Link to="/login" className="font-bold text-blue-600 dark:text-blue-400 hover:underline">
            Sign In here
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
};

export default RegisterPage;
