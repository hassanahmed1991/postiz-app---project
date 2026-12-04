import {
  Body,
  Controller,
  DefaultValuePipe,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { getCookieUrlFromDomain } from '@gitroom/helpers/subdomain/subdomain.management';
import { PrismaService } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import type { Request, Response } from 'express';
import {
  PlatformAdminGuard,
  type PlatformAdminRequest,
  assertWorkspaceRequestOrigin,
  workspaceSessionUserId,
} from '@gitroom/backend/services/workspaces/platform-admin.guard';
import {
  AcceptWorkspaceOwnerDto,
  CreateWorkspaceDto,
  WorkspaceAccessDto,
  WorkspaceOwnerDto,
  WorkspacePlanDto,
} from '@gitroom/backend/services/workspaces/workspace.dto';
import { WorkspaceManagementService } from '@gitroom/backend/services/workspaces/workspace-management.service';

@Controller('/admin/workspaces')
@UseGuards(PlatformAdminGuard)
export class WorkspaceAdminController {
  constructor(private readonly workspaces: WorkspaceManagementService) {}

  @Get()
  list(
    @Query('search') search?: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page = 1
  ) {
    return this.workspaces.list(search, Math.max(1, Math.min(page, 100000)));
  }

  @Get('/activity')
  activity() {
    return this.workspaces.events();
  }

  @Post()
  create(@Req() req: PlatformAdminRequest, @Body() dto: CreateWorkspaceDto) {
    return this.workspaces.create(req.platformAdminId, dto);
  }

  @Post('/:id/owner-invitations')
  invite(
    @Req() req: PlatformAdminRequest,
    @Param('id') id: string,
    @Body() dto: WorkspaceOwnerDto
  ) {
    return this.workspaces.inviteOwner(req.platformAdminId, id, dto.ownerEmail);
  }

  @Patch('/:id/plan')
  updatePlan(
    @Req() req: PlatformAdminRequest,
    @Param('id') id: string,
    @Body() dto: WorkspacePlanDto
  ) {
    return this.workspaces.updatePlan(req.platformAdminId, id, dto);
  }

  @Patch('/:id/access')
  setAccess(
    @Req() req: PlatformAdminRequest,
    @Param('id') id: string,
    @Body() dto: WorkspaceAccessDto
  ) {
    return this.workspaces.setAccess(req.platformAdminId, id, dto.suspended);
  }
}

@Controller('/workspaces')
export class WorkspaceAccessController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspaces: WorkspaceManagementService
  ) {}

  @Post('/accept-owner-invitation')
  @HttpCode(200)
  accept(@Req() request: Request, @Body() dto: AcceptWorkspaceOwnerDto) {
    assertWorkspaceRequestOrigin(request);
    this.assertNotImpersonating(request);
    return this.workspaces.accept(dto, workspaceSessionUserId(request));
  }

  @Get('/:workspace')
  getWorkspace(@Req() request: Request, @Param('workspace') workspace: string) {
    return this.findWorkspace(request, workspace);
  }

  @Post('/:workspace/open')
  @HttpCode(200)
  async open(
    @Req() request: Request,
    @Param('workspace') workspace: string,
    @Res({ passthrough: true }) response: Response
  ) {
    assertWorkspaceRequestOrigin(request);
    const org = await this.findWorkspace(request, workspace);
    response.cookie('showorg', org.id, {
      domain: getCookieUrlFromDomain(process.env.FRONTEND_URL!),
      ...(!process.env.NOT_SECURED
        ? { secure: true, httpOnly: true, sameSite: 'none' }
        : {}),
      expires: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    });
    return org;
  }

  private assertNotImpersonating(request: Request) {
    if (request.cookies?.impersonate || request.headers.impersonate) {
      throw new ForbiddenException(
        'Exit impersonation to open a workspace or accept an invitation'
      );
    }
  }

  private async findWorkspace(request: Request, workspace: string) {
    this.assertNotImpersonating(request);
    const userId = workspaceSessionUserId(request);
    if (!userId) throw new UnauthorizedException();
    const result = await this.prisma.organization.findFirst({
      where: {
        OR: [
          { workspaceSlug: workspace },
          { id: workspace, workspaceSlug: null },
        ],
        deletedAt: null,
        suspendedAt: null,
        users: {
          some: {
            userId,
            disabled: false,
            user: { activated: true, deletedAt: null },
          },
        },
      },
      select: { id: true, name: true, workspaceSlug: true },
    });
    if (!result) throw new NotFoundException('Workspace not found');
    return result;
  }
}
