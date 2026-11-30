import { Controller, Get, Header, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { OrganizationContextGuard } from '../auth/guards/organization-context.guard';
import type { AuthenticatedUser } from '../auth/auth.types';
import { InvestigationWorklistQueryDto } from './investigations.dto';
import { InvestigationsService } from './investigations.service';

@Controller('organizations/:organizationId/investigations')
@UseGuards(OrganizationContextGuard)
export class InvestigationsController {
  constructor(private readonly service:InvestigationsService) {}
  @Get()
  @Header('Cache-Control','no-store')
  @RequirePermissions('encounters.read','care.read')
  list(
    @Param('organizationId',ParseUUIDPipe) org:string,
    @Query() query:InvestigationWorklistQueryDto,
    @CurrentUser() actor:AuthenticatedUser,
  ) { return this.service.list(org,actor,query); }
}
