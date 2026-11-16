import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { OrganizationContextGuard } from '../auth/guards/organization-context.guard';
import { AddAvailabilityDto, AvailabilityOptionsDto, CalendarQueryDto, CalendarVersionDto, SaveAvailabilityDto } from './availability.dto';
import { AvailabilityService } from './availability.service';
@Controller('organizations/:organizationId/availability') @UseGuards(OrganizationContextGuard)
export class AvailabilityController {
  constructor(private readonly service:AvailabilityService){}
  @Get('options') @RequirePermissions('availability.read') @Header('Cache-Control','no-store')
  options(@Param('organizationId',ParseUUIDPipe) org:string,@Query() q:AvailabilityOptionsDto,@CurrentUser() actor:AuthenticatedUser){return this.service.options(org,actor,q.facilityId);}
  @Get() @RequirePermissions('availability.read') @Header('Cache-Control','no-store')
  calendar(@Param('organizationId',ParseUUIDPipe) org:string,@Query() q:CalendarQueryDto,@CurrentUser() actor:AuthenticatedUser){return this.service.calendar(org,q,actor);}
  @Post() @RequirePermissions('availability.read') @Header('Cache-Control','no-store')
  add(@Param('organizationId',ParseUUIDPipe) org:string,@Body() dto:AddAvailabilityDto,@CurrentUser() actor:AuthenticatedUser){return this.service.change(org,dto,actor,'ADD');}
  @Put(':id') @RequirePermissions('availability.read') @Header('Cache-Control','no-store')
  update(@Param('organizationId',ParseUUIDPipe) org:string,@Param('id',ParseUUIDPipe) id:string,@Body() dto:SaveAvailabilityDto,@CurrentUser() actor:AuthenticatedUser){return this.service.change(org,dto,actor,'UPDATE',id);}
  @Post(':id/remove') @RequirePermissions('availability.read') @Header('Cache-Control','no-store')
  remove(@Param('organizationId',ParseUUIDPipe) org:string,@Param('id',ParseUUIDPipe) id:string,@Body() dto:CalendarVersionDto,@CurrentUser() actor:AuthenticatedUser){return this.service.change(org,dto,actor,'REMOVE',id);}
}
