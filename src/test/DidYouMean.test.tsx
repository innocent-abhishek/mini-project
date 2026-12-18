import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DidYouMeanBanner } from '../components/search/DidYouMeanBanner';

describe('DidYouMeanBanner Component Tests', () => {
  it('renders nothing when suggestion is null', () => {
    const { container } = render(
      <DidYouMeanBanner
        suggestion={null}
        onAccept={vi.fn()}
        onReject={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders suggestion text with "Did you mean:" and buttons', () => {
    render(
      <DidYouMeanBanner
        suggestion="renewable energy storage"
        onAccept={vi.fn()}
        onReject={vi.fn()}
      />
    );

    expect(screen.getByText(/Did you mean:/i)).toBeInTheDocument();
    expect(screen.getByText('renewable energy storage')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Yes, search this/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /No, keep my search/i })).toBeInTheDocument();
  });

  it('triggers onAccept when "Yes, search this" is clicked', () => {
    const handleAccept = vi.fn();
    const handleReject = vi.fn();

    render(
      <DidYouMeanBanner
        suggestion="solar battery"
        onAccept={handleAccept}
        onReject={handleReject}
      />
    );

    const yesBtn = screen.getByRole('button', { name: /Yes, search this/i });
    fireEvent.click(yesBtn);

    expect(handleAccept).toHaveBeenCalledTimes(1);
    expect(handleAccept).toHaveBeenCalledWith('solar battery');
    expect(handleReject).not.toHaveBeenCalled();
  });

  it('triggers onReject when "No, keep my search" is clicked', () => {
    const handleAccept = vi.fn();
    const handleReject = vi.fn();

    render(
      <DidYouMeanBanner
        suggestion="semiconductor technology"
        onAccept={handleAccept}
        onReject={handleReject}
      />
    );

    const noBtn = screen.getByRole('button', { name: /No, keep my search/i });
    fireEvent.click(noBtn);

    expect(handleReject).toHaveBeenCalledTimes(1);
    expect(handleAccept).not.toHaveBeenCalled();
  });

  it('triggers onAccept when clicking the underlined suggestion text button', () => {
    const handleAccept = vi.fn();
    const handleReject = vi.fn();

    render(
      <DidYouMeanBanner
        suggestion="photovoltaic cell"
        onAccept={handleAccept}
        onReject={handleReject}
      />
    );

    const textBtn = screen.getByText('photovoltaic cell');
    fireEvent.click(textBtn);

    expect(handleAccept).toHaveBeenCalledWith('photovoltaic cell');
  });

  it('applies indigo theme when accentColor is indigo', () => {
    const { container } = render(
      <DidYouMeanBanner
        suggestion="battery"
        onAccept={vi.fn()}
        onReject={vi.fn()}
        accentColor="indigo"
      />
    );

    const yesBtn = screen.getByRole('button', { name: /Yes, search this/i });
    expect(yesBtn.className).toContain('indigo');
  });
});
