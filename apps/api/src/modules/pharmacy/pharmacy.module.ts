import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CareModule } from '../care/care.module';
import { EncountersRepository } from '../encounters/encounters.repository';
import { PharmacyController } from './pharmacy.controller';
import { PharmacyService } from './pharmacy.service';
@Module({imports:[AuthModule,CareModule],controllers:[PharmacyController],providers:[EncountersRepository,PharmacyService]})
export class PharmacyModule {}
