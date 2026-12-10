/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { StaffDashboardPage } from '../../staff/pages/StaffDashboardPage';

export const TrainerDashboardPage: React.FC = () => {
  return <StaffDashboardPage initialSection="dashboard" />;
};
