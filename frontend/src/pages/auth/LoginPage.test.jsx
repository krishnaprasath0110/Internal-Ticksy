import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LazyMotion, domAnimation } from 'framer-motion';
import LoginPage from './LoginPage';
import { useAuth } from '../../context/AuthContext';

jest.mock('../../context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../../context/ThemeContext', () => ({
  useTheme: () => ({ isDark: false }),
}));

jest.mock('../../services/auth', () => ({
  login: jest.fn(),
}));

describe('LoginPage', () => {
  beforeEach(() => {
    useAuth.mockReturnValue({
      login: jest.fn(),
      isAuthenticated: false,
    });
  });

  test('renders Futurense split-screen branding and sign-in form', () => {
    render(
      <LazyMotion features={domAnimation}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </LazyMotion>
    );

    expect(screen.getByText('Internal Ticksy')).toBeInTheDocument();
    expect(screen.getByText('Futurense')).toBeInTheDocument();
    expect(screen.getByText(/Every Ticket Tracked\./i)).toBeInTheDocument();
    expect(screen.getByText(/Every Issue Resolved\./i)).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(
      screen.getByText('Enter your email and password to access your workspace.')
    ).toBeInTheDocument();

    expect(screen.getByPlaceholderText('name@futurense.com')).toBeInTheDocument();
    const passwordInput = screen.getByPlaceholderText('Enter your password');
    expect(passwordInput).toHaveAttribute('type', 'password');

    const toggleBtn = screen.getByRole('button', { name: 'Show password' });
    fireEvent.click(toggleBtn);
    expect(passwordInput).toHaveAttribute('type', 'text');

    expect(screen.getByRole('link', { name: 'Forgot password' })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
});
