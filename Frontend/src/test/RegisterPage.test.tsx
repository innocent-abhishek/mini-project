import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from '../contexts/ThemeContext';
import { AuthProvider } from '../contexts/AuthContext';
import RegisterPage from '../pages/auth/RegisterPage';
import { apiClient } from '../lib/apiClient';

vi.mock('../lib/apiClient', () => ({
  apiClient: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

describe('RegisterPage UI and Role Switching Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderRegisterPage = () => {
    return render(
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <RegisterPage />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    );
  };

  it('renders with centered layout container and stakeholder role tabs', () => {
    renderRegisterPage();

    expect(screen.getByText('Create Your Account')).toBeInTheDocument();
    expect(screen.getByText('Step 1: Select Your Stakeholder Role')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /student\s+academic/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /researcher\s+domain/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /attorney\s+bar/i })).toBeInTheDocument();
  });

  it('confirms Area of Interest / Focus has been completely removed from the UI', () => {
    renderRegisterPage();

    // Student is active by default
    expect(screen.getByPlaceholderText(/KLE Technological University/i)).toBeInTheDocument();
    expect(screen.queryByText(/Area of Interest/i)).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/Advanced Materials, Clean Energy/i)).not.toBeInTheDocument();
  });

  it('displays Student fields by default and switches to Researcher cleanly', () => {
    renderRegisterPage();

    // Verify student fields are visible
    const universityInput = screen.getByPlaceholderText(/KLE Technological University/i);
    const rollNumberInput = screen.getByPlaceholderText(/01FE21BCS045/i);
    expect(universityInput).toBeInTheDocument();
    expect(rollNumberInput).toBeInTheDocument();

    // Fill in Student-only details
    fireEvent.change(universityInput, { target: { value: 'KLE Tech University' } });
    fireEvent.change(rollNumberInput, { target: { value: '01FE21BCS999' } });

    // Switch to Researcher
    const researcherTab = screen.getByRole('button', { name: /researcher\s+domain/i });
    fireEvent.click(researcherTab);

    // Verify Student fields are unmounted/cleared
    expect(screen.queryByPlaceholderText(/KLE Technological University/i)).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/01FE21BCS045/i)).not.toBeInTheDocument();

    // Verify Researcher fields are now displayed
    expect(screen.getByPlaceholderText(/Indian Institute of Science/i)).toBeInTheDocument();
    expect(screen.getByText('Research Designation')).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Semiconductor Nanotechnology/i)).toBeInTheDocument();
  });

  it('switches from Researcher to Attorney cleanly and clears Researcher fields', () => {
    renderRegisterPage();

    // Switch to Researcher
    const researcherTab = screen.getByRole('button', { name: /researcher\s+domain/i });
    fireEvent.click(researcherTab);

    // Enter Researcher details
    const institutionInput = screen.getByPlaceholderText(/Indian Institute of Science/i);
    fireEvent.change(institutionInput, { target: { value: 'Indian Institute of Science' } });

    // Switch to Attorney
    const attorneyTab = screen.getByRole('button', { name: /attorney\s+bar/i });
    fireEvent.click(attorneyTab);

    // Verify Researcher fields are cleared/unmounted
    expect(screen.queryByPlaceholderText(/Indian Institute of Science/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Research Designation')).not.toBeInTheDocument();

    // Verify Attorney fields are displayed
    expect(screen.getByPlaceholderText(/Adv\. Priya Sharma/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Bar Council of India/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/KAR\/1234\/2018/i)).toBeInTheDocument();
  });

  it('switches from Attorney to Student cleanly and clears Attorney fields', () => {
    renderRegisterPage();

    // Switch to Attorney
    const attorneyTab = screen.getByRole('button', { name: /attorney\s+bar/i });
    fireEvent.click(attorneyTab);

    // Enter Attorney details
    const attorneyNameInput = screen.getByPlaceholderText(/Adv\. Priya Sharma/i);
    fireEvent.change(attorneyNameInput, { target: { value: 'Adv. Priya Sharma' } });

    // Switch back to Student
    const studentTab = screen.getByRole('button', { name: /student\s+academic/i });
    fireEvent.click(studentTab);

    // Verify Attorney fields are removed
    expect(screen.queryByPlaceholderText(/Adv\. Priya Sharma/i)).not.toBeInTheDocument();

    // Verify Student fields are back and fresh
    const universityInput = screen.getByPlaceholderText(/KLE Technological University/i) as HTMLInputElement;
    expect(universityInput).toBeInTheDocument();
    expect(universityInput.value).toBe('');
  });

  it('preserves common account fields across multiple role switches', () => {
    renderRegisterPage();

    // Populate common account fields
    const firstNameInput = screen.getByPlaceholderText(/e\.g\. Aarav/i);
    const lastNameInput = screen.getByPlaceholderText(/e\.g\. Sharma/i);
    const emailInput = screen.getByPlaceholderText(/yourname@gmail\.com/i);
    const orgInput = screen.getByPlaceholderText(/Research Lab, Corporation/i);

    fireEvent.change(firstNameInput, { target: { value: 'Kavita' } });
    fireEvent.change(lastNameInput, { target: { value: 'Patil' } });
    fireEvent.change(emailInput, { target: { value: 'kavita.patil@gmail.com' } });
    fireEvent.change(orgInput, { target: { value: 'Tech Innovations Ltd' } });

    // Switch to Researcher
    fireEvent.click(screen.getByRole('button', { name: /researcher\s+domain/i }));

    // Verify common fields are still intact
    expect((screen.getByPlaceholderText(/e\.g\. Aarav/i) as HTMLInputElement).value).toBe('Kavita');
    expect((screen.getByPlaceholderText(/e\.g\. Sharma/i) as HTMLInputElement).value).toBe('Patil');
    expect((screen.getByPlaceholderText(/yourname@gmail\.com/i) as HTMLInputElement).value).toBe(
      'kavita.patil@gmail.com'
    );
    expect((screen.getByPlaceholderText(/Research Lab, Corporation/i) as HTMLInputElement).value).toBe(
      'Tech Innovations Ltd'
    );

    // Switch to Attorney
    fireEvent.click(screen.getByRole('button', { name: /attorney\s+bar/i }));

    // Verify common fields are still intact
    expect((screen.getByPlaceholderText(/e\.g\. Aarav/i) as HTMLInputElement).value).toBe('Kavita');
    expect((screen.getByPlaceholderText(/e\.g\. Sharma/i) as HTMLInputElement).value).toBe('Patil');
    expect((screen.getByPlaceholderText(/yourname@gmail\.com/i) as HTMLInputElement).value).toBe(
      'kavita.patil@gmail.com'
    );
    expect((screen.getByPlaceholderText(/Research Lab, Corporation/i) as HTMLInputElement).value).toBe(
      'Tech Innovations Ltd'
    );

    // Switch back to Student
    fireEvent.click(screen.getByRole('button', { name: /student\s+academic/i }));

    // Verify common fields are still intact
    expect((screen.getByPlaceholderText(/e\.g\. Aarav/i) as HTMLInputElement).value).toBe('Kavita');
    expect((screen.getByPlaceholderText(/e\.g\. Sharma/i) as HTMLInputElement).value).toBe('Patil');
  });

  it('submits only role-specific fields and isolates payload from other roles', async () => {
    (apiClient.post as any).mockResolvedValueOnce({
      data: { success: true, message: 'Account created successfully' },
    });

    renderRegisterPage();

    // Fill common account fields
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Aarav/i), { target: { value: 'Rohan' } });
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Sharma/i), { target: { value: 'Verma' } });
    fireEvent.change(screen.getByPlaceholderText(/yourname@gmail\.com/i), {
      target: { value: 'rohan.verma@gmail.com' },
    });
    fireEvent.change(screen.getByPlaceholderText(/9876543210/i), { target: { value: '9876543210' } });
    fireEvent.change(screen.getByPlaceholderText(/Select or type city|Hubballi/i), {
      target: { value: 'Hubballi' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Min 12 characters/i), {
      target: { value: 'SecurePass@2026!' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Re-enter your password/i), {
      target: { value: 'SecurePass@2026!' },
    });

    // First, enter some student information while in STUDENT tab
    fireEvent.change(screen.getByPlaceholderText(/KLE Technological University/i), {
      target: { value: 'Old University' },
    });
    fireEvent.change(screen.getByPlaceholderText(/01FE21BCS045/i), {
      target: { value: 'OLD-ROLL-123' },
    });

    // Switch to Researcher
    fireEvent.click(screen.getByRole('button', { name: /researcher\s+domain/i }));

    // Fill Researcher fields
    fireEvent.change(screen.getByPlaceholderText(/Indian Institute of Science/i), {
      target: { value: 'National Research Lab' },
    });
    // Select research designation
    const allCombos = screen.getAllByRole('combobox');
    // Designation select is the one with RESEARCH_SCHOLAR
    const designationSelect = allCombos.find((c) =>
      c.innerHTML.includes('RESEARCH_SCHOLAR')
    )!;
    fireEvent.change(designationSelect, {
      target: { value: 'RESEARCH_SCHOLAR' },
    });

    fireEvent.change(screen.getByPlaceholderText(/Electronic Systems Engineering/i), {
      target: { value: 'Quantum Computing' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Semiconductor Nanotechnology/i), {
      target: { value: 'Quantum Algorithms' },
    });

    const qualificationSelect = allCombos.find((c) =>
      c.innerHTML.includes('Ph.D. / Doctorate')
    )!;
    fireEvent.change(qualificationSelect, {
      target: { value: 'Ph.D. / Doctorate' },
    });

    // Accept legal checkboxes
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[0]);
    fireEvent.click(checkboxes[1]);

    // Fill the 5 security question answers
    for (let i = 1; i <= 5; i++) {
      fireEvent.change(screen.getByPlaceholderText(new RegExp(`Enter your answer for question #${i}`, 'i')), {
        target: { value: `Test Security Answer ${i}` },
      });
    }

    // Submit form
    fireEvent.click(screen.getByRole('button', { name: /Complete Registration \(Researcher\)/i }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledTimes(1);
    });

    const [endpoint, payload] = (apiClient.post as any).mock.calls[0];
    expect(endpoint).toBe('/auth/register');
    expect(payload.role).toBe('RESEARCHER');
    expect(payload.firstName).toBe('Rohan');
    expect(payload.lastName).toBe('Verma');
    expect(payload.institution).toBe('National Research Lab');
    expect(payload.designation).toBe('RESEARCH_SCHOLAR');

    // Confirm that NO student fields (like universityName, rollNumber) leaked into the payload
    expect(payload.universityName).toBeUndefined();
    expect(payload.rollNumber).toBeUndefined();
    expect(payload.areaOfInterest).toBeUndefined();
    expect(payload.expectedGraduationYear).toBeUndefined();

    // Confirm that NO attorney fields leaked into the payload
    expect(payload.enrollmentNumber).toBeUndefined();
    expect(payload.jurisdiction).toBeUndefined();

    // Confirm that 5 security questions are included
    expect(payload.securityQuestions).toHaveLength(5);
    expect(payload.securityQuestions[0].answer).toBe('Test Security Answer 1');
  });
});
