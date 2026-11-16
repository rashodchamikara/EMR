import { AvailabilityModule } from '../availability/availability.module';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AppointmentsController } from './appointments.controller';
import { AppointmentsService } from './appointments.service';
@Module({ imports: [AuthModule,AvailabilityModule], controllers: [AppointmentsController], providers: [AppointmentsService] })
export class AppointmentsModule {}
