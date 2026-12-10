import React from 'react';
import { StitchHomeView } from '../components/stitch/StitchHomeView';

/**
 * GYM REVOLUTION — Visitor Homepage
 * Renders the newly integrated Stitch AI Home UI exclusively, isolated from
 * legacy Home UI components and data configs.
 */
export const HomePage: React.FC = () => {
  return <StitchHomeView />;
};
