import { describe, it, expect } from 'vitest';
import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from '../contexts/ThemeContext';
import { AuthProvider } from '../contexts/AuthContext';
import LandingPage from '../pages/LandingPage';

describe('LandingPage UI Component Tests', () => {
  const renderLandingPage = () => {
    return render(
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <LandingPage />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    );
  };

  it('renders PatentFind branding and hero header', () => {
    renderLandingPage();
    expect(screen.getAllByText(/Patent/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Find the Right/i)).toBeInTheDocument();
  });

  it('displays search input and suggested search terms', () => {
    renderLandingPage();
    const searchInput = screen.getByPlaceholderText(/Search patents, inventors, technology areas.../i);
    expect(searchInput).toBeInTheDocument();

    expect(screen.getByText('Artificial Intelligence')).toBeInTheDocument();
    expect(screen.getByText('Renewable Energy')).toBeInTheDocument();
    expect(screen.getByText('Blockchain')).toBeInTheDocument();
    expect(screen.getByText('Healthcare')).toBeInTheDocument();
  });

  it('renders all four core feature highlights', () => {
    renderLandingPage();
    expect(screen.getByText('Fast & Accurate Search')).toBeInTheDocument();
    expect(screen.getByText('Global Patent Coverage')).toBeInTheDocument();
    expect(screen.getByText('Advanced Filters')).toBeInTheDocument();
    expect(screen.getByText('Reliable Patent Database')).toBeInTheDocument();
  });

  it('displays the FAQ section with key questions', () => {
    renderLandingPage();
    expect(screen.getByText('What is PatentFind?')).toBeInTheDocument();
    expect(screen.getByText('Who can register on PatentFind?')).toBeInTheDocument();
    expect(screen.getByText('What roles are supported?')).toBeInTheDocument();
  });
});
