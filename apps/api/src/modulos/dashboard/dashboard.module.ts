import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller';
import { DashboardRepo } from './dashboard.repo';

@Module({ controllers: [DashboardController], providers: [DashboardRepo] })
export class DashboardModule {}
