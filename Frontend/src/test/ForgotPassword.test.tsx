import { describe, it, expect, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from '../contexts/ThemeContext';
import { AuthProvider } from '../contexts/AuthContext';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage';
import { apiClient } from '../lib/apiClient';

vi.mock('../lib/apiClient', () => ({
  apiClient: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

describe('ForgotPasswordPage Security-Questions-Based Password Recovery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderForgotPasswordPage = () => {
    return render(
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <ForgotPasswordPage />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    );
  };

  const getEmailInput = () => {
    const input = document.querySelector<HTMLInputElement>('input[type="email"]');
    if (!input) throw new Error('Email input was not found');
    return input;
  };

  const getSecurityAnswerInput = (index: number) => {
    const input = document.querySelectorAll<HTMLInputElement>('input[type="text"]')[index - 1];
    if (!input) throw new Error(`Security answer input ${index} was not found`);
    return input;
  };

  const getPasswordInput = (index: number) => {
    const input = document.querySelectorAll<HTMLInputElement>('input[type="password"]')[index - 1];
    if (!input) throw new Error(`Password input ${index} was not found`);
    return input;
  };

  it('renders Step 1 with email input and no-email-required security notice', () => {
    renderForgotPasswordPage();

    expect(screen.getByText('Recover Your Account')).toBeInTheDocument();
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    expect(getEmailInput()).toBeInTheDocument();
    expect(screen.getByText(/No Email Required for Reset/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue to Security Questions/i })).toBeInTheDocument();
  });

  it('displays clear informational message if existing account has no security questions configured', async () => {
    (apiClient.post as any).mockRejectedValueOnce({
      response: {
        status: 400,
        data: {
          code: 'NO_SECURITY_QUESTIONS',
          message: 'This account has not configured security questions yet.',
        },
      },
    });

    renderForgotPasswordPage();

    const emailInput = getEmailInput();
    fireEvent.change(emailInput, { target: { value: 'legacy@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Security Questions/i }));

    await waitFor(() => {
      expect(screen.getByText(/This account has not configured security questions yet/i)).toBeInTheDocument();
      expect(screen.getByText(/If you are an existing user who registered before security questions/i)).toBeInTheDocument();
    });
  });

  it('advances to Step 2 and displays the 5 security questions registered for the user', async () => {
    (apiClient.post as any).mockResolvedValueOnce({
      data: {
        success: true,
        questions: [
          'What was the name of your first school?',
          'What was the name of your childhood best friend?',
          'In which city were you born?',
          "What was your first pet's name?",
          'What was your favourite childhood subject?',
        ],
      },
    });

    renderForgotPasswordPage();

    const emailInput = getEmailInput();
    fireEvent.change(emailInput, { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Security Questions/i }));

    await waitFor(() => {
      expect(screen.getByText('Verify Security Questions')).toBeInTheDocument();
      expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();
      expect(screen.getByText('What was the name of your first school?')).toBeInTheDocument();
      expect(screen.getByText('In which city were you born?')).toBeInTheDocument();
      expect(screen.getByText("What was your first pet's name?")).toBeInTheDocument();
    });
  });

  it('displays generic error message when one or more answers are incorrect', async () => {
    // Questions fetch mock
    (apiClient.post as any).mockResolvedValueOnce({
      data: {
        success: true,
        questions: [
          'What was the name of your first school?',
          'What was the name of your childhood best friend?',
          'In which city were you born?',
          "What was your first pet's name?",
          'What was your favourite childhood subject?',
        ],
      },
    });

    renderForgotPasswordPage();

    const emailInput = getEmailInput();
    fireEvent.change(emailInput, { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Security Questions/i }));

    await waitFor(() => {
      expect(screen.getByText('Verify Security Questions')).toBeInTheDocument();
    });

    // Answers verification rejection mock
    (apiClient.post as any).mockRejectedValueOnce({
      response: {
        status: 400,
        data: {
          success: false,
          message: 'Security question verification failed. One or more answers are incorrect.',
        },
      },
    });

    // Fill answers with one wrong
    for (let i = 1; i <= 5; i++) {
      fireEvent.change(getSecurityAnswerInput(i), {
        target: { value: `Answer ${i}` },
      });
    }

    fireEvent.click(screen.getByRole('button', { name: /Verify Answers & Proceed/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Security question verification failed. One or more answers are incorrect.')
      ).toBeInTheDocument();
    });
  });

  it('completes the entire recovery flow: verifies questions, resets password, and displays success', async () => {
    // 1. Questions fetch mock
    (apiClient.post as any).mockResolvedValueOnce({
      data: {
        success: true,
        questions: [
          'What was the name of your first school?',
          'What was the name of your childhood best friend?',
          'In which city were you born?',
          "What was your first pet's name?",
          'What was your favourite childhood subject?',
        ],
      },
    });

    renderForgotPasswordPage();

    // Submit email
    fireEvent.change(getEmailInput(), {
      target: { value: 'user@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Continue to Security Questions/i }));

    await waitFor(() => {
      expect(screen.getByText('Verify Security Questions')).toBeInTheDocument();
    });

    // 2. Answers verify mock
    (apiClient.post as any).mockResolvedValueOnce({
      data: {
        success: true,
        resetToken: 'mock_secure_reset_token_xyz123',
      },
    });

    // Fill 5 answers
    for (let i = 1; i <= 5; i++) {
      fireEvent.change(getSecurityAnswerInput(i), {
        target: { value: `Correct Answer ${i}` },
      });
    }

    fireEvent.click(screen.getByRole('button', { name: /Verify Answers & Proceed/i }));

    // Advances to Set New Password view
    await waitFor(() => {
      expect(screen.getByText('Create New Password')).toBeInTheDocument();
      expect(screen.getByText('Step 3 of 3')).toBeInTheDocument();
    });

    // 4. Reset password mock
    (apiClient.post as any).mockResolvedValueOnce({
      data: {
        success: true,
        message: 'Password reset successful',
      },
    });

    fireEvent.change(getPasswordInput(1), {
      target: { value: 'SecureNewPassword123!' },
    });
    fireEvent.change(getPasswordInput(2), {
      target: { value: 'SecureNewPassword123!' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    // Advances to Success view
    await waitFor(() => {
      expect(screen.getByText('Password Reset Complete')).toBeInTheDocument();
      expect(screen.getByText('Credentials Updated')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Sign In With New Password/i })).toBeInTheDocument();
    });
  });
});
