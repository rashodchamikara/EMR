import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EncountersRepository } from '../encounters/encounters.repository';
import { AvailabilityController } from './availability.controller';
import { AvailabilityService } from './availability.service';
@Module({imports:[AuthModule],controllers:[AvailabilityController],providers:[AvailabilityService,EncountersRepository],exports:[AvailabilityService]})
export class AvailabilityModule {}
