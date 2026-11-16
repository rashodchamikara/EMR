import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EncountersController } from './encounters.controller';
import { EncountersRepository } from './encounters.repository';
import { EncountersService } from './encounters.service';
@Module({imports:[AuthModule],controllers:[EncountersController],providers:[EncountersService,EncountersRepository]})
export class EncountersModule {}
