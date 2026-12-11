import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LazyMotion, domAnimation } from 'framer-motion';
import HeroStatDeck3D from './HeroStatDeck3D';

const mockNavigate = jest.fn();

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}));

describe('HeroStatDeck3D', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
  });

  test('renders 3 vibrant 3D summary cards with aggregated counts and clickable filter pills', () => {
    render(
      <LazyMotion features={domAnimation}>
        <MemoryRouter>
          <HeroStatDeck3D
            ticketCounts={{
              total: 50,
              open: 12,
              in_progress: 8,
              resolved: 10,
              closed: 20,
              delayed_open: 3,
              delayed_in_progress: 2,
            }}
          />
        </MemoryRouter>
      </LazyMotion>
    );

    expect(screen.getByText('Active Queue')).toBeInTheDocument();
    expect(screen.getByText('20')).toBeInTheDocument();
    expect(screen.getByText('12 Open')).toBeInTheDocument();
    expect(screen.getByText('8 In Progress')).toBeInTheDocument();

    expect(screen.getByText('Resolved & Closed')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
    expect(screen.getByText('60%')).toBeInTheDocument();
    expect(screen.getByText('10 Resolved')).toBeInTheDocument();
    expect(screen.getByText('20 Closed')).toBeInTheDocument();
    expect(screen.queryByText('Live Workload')).not.toBeInTheDocument();

    expect(screen.getByText('Delayed SLA')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('3 Open')).toBeInTheDocument();
    expect(screen.getByText('2 In Progress')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Active Queue'));
    expect(mockNavigate).toHaveBeenCalledWith('/tickets?status=open,in-progress');

    fireEvent.click(screen.getByText('Delayed SLA'));
    expect(mockNavigate).toHaveBeenCalledWith('/tickets?delayed=true&status=open,in-progress');
  });
});
