import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { AuthService } from '@gitroom/helpers/auth/auth.service';
import { PrismaService } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import {
  AcceptWorkspaceOwnerDto,
  CreateWorkspaceDto,
  WorkspacePlanDto,
} from './workspace.dto';

const workspaceSelect = {
  id: true,
  name: true,
  workspaceSlug: true,
  suspendedAt: true,
  createdAt: true,
  subscription: {
    select: {
      subscriptionTier: true,
      totalChannels: true,
      period: true,
      provider: true,
      deletedAt: true,
    },
  },
  _count: {
    select: {
      users: { where: { disabled: false, user: { deletedAt: null } } },
    },
  },
  users: {
    where: { role: 'SUPERADMIN', disabled: false, user: { deletedAt: null } },
    select: { user: { select: { email: true } } },
    orderBy: { createdAt: 'asc' },
    take: 5,
  },
} satisfies Prisma.OrganizationSelect;

const tokenHash = (token: string) =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class WorkspaceManagementService {
  constructor(private readonly prisma: PrismaService) {}

  async list(search = '', page = 1) {
    const query = search.trim().slice(0, 100);
    const where: Prisma.OrganizationWhereInput = {
      deletedAt: null,
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: 'insensitive' } },
              { workspaceSlug: { contains: query, mode: 'insensitive' } },
              {
                users: {
                  some: {
                    user: { email: { contains: query, mode: 'insensitive' } },
                  },
                },
              },
            ],
          }
        : {}),
    };
    const limit = 20;
    const [workspaces, total] = await this.prisma.$transaction([
      this.prisma.organization.findMany({
        where,
        select: workspaceSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.organization.count({ where }),
    ]);
    return { workspaces, total, page, limit };
  }

  async create(actorId: string, dto: CreateWorkspaceDto) {
    const name = dto.name.trim();
    if (name.length < 2)
      throw new BadRequestException('Enter a workspace name');
    try {
      return await this.prisma.$transaction(async (tx) => {
        const workspace = await tx.organization.create({
          data: {
            name,
            workspaceSlug: dto.slug,
            subscription: { create: this.manualPlan(dto) },
          },
          select: workspaceSelect,
        });
        const invitation = await this.issueInvite(
          tx,
          actorId,
          workspace.id,
          dto.ownerEmail
        );
        await this.audit(tx, workspace.id, actorId, 'workspace.created', {
          slug: dto.slug,
          plan: dto.tier,
        });
        return { workspace, invitation };
      });
    } catch (error) {
      this.rethrowDuplicate(error, 'That workspace URL is already in use');
    }
  }

  async inviteOwner(actorId: string, id: string, email: string) {
    return this.prisma.$transaction(async (tx) => {
      const workspace = await this.lockWorkspace(tx, id);
      if (workspace.suspendedAt)
        throw new ConflictException(
          'Reactivate the workspace before inviting an owner'
        );
      return this.issueInvite(tx, actorId, id, email);
    });
  }

  async updatePlan(actorId: string, id: string, dto: WorkspacePlanDto) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.lockWorkspace(tx, id);
        const plan = await tx.subscription.findUnique({
          where: { organizationId: id },
        });
        if (
          plan?.identifier ||
          (plan && !plan.deletedAt && plan.provider !== 'manual')
        ) {
          throw new ConflictException(
            'This workspace has a provider-managed subscription'
          );
        }
        const data = {
          ...this.manualPlan(dto),
          deletedAt: null,
          cancelAt: null,
        };
        if (plan) {
          const updated = await tx.subscription.updateMany({
            where: {
              id: plan.id,
              identifier: null,
              OR: [{ provider: 'manual' }, { deletedAt: { not: null } }],
            },
            data,
          });
          if (!updated.count)
            throw new ConflictException(
              'The subscription changed. Refresh and try again.'
            );
        } else {
          await tx.subscription.create({
            data: { ...data, organizationId: id },
          });
        }
        await this.audit(tx, id, actorId, 'plan.updated', {
          tier: dto.tier,
          period: dto.period,
          channelLimit: dto.channelLimit,
        });
        return tx.organization.findUniqueOrThrow({
          where: { id },
          select: workspaceSelect,
        });
      });
    } catch (error) {
      this.rethrowDuplicate(
        error,
        'The subscription changed. Refresh and try again.'
      );
    }
  }

  async setAccess(actorId: string, id: string, suspended: boolean) {
    return this.prisma.$transaction(async (tx) => {
      const workspace = await this.lockWorkspace(tx, id);
      if (Boolean(workspace.suspendedAt) !== suspended) {
        await tx.organization.update({
          where: { id },
          data: { suspendedAt: suspended ? new Date() : null },
        });
        await this.audit(
          tx,
          id,
          actorId,
          suspended ? 'workspace.suspended' : 'workspace.reactivated',
          {}
        );
      }
      return tx.organization.findUniqueOrThrow({
        where: { id },
        select: workspaceSelect,
      });
    });
  }

  async events() {
    return this.prisma.workspaceManagementEvent.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 50,
      select: {
        id: true,
        actorId: true,
        action: true,
        detail: true,
        createdAt: true,
        organization: { select: { id: true, name: true } },
      },
    });
  }

  async accept(dto: AcceptWorkspaceOwnerDto, sessionUserId?: string) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const invitation = await tx.workspaceOwnerInvitation.findUnique({
          where: { tokenHash: tokenHash(dto.token) },
        });
        if (!invitation)
          throw new NotFoundException('This invitation is invalid or expired');
        const workspace = await this.lockWorkspace(
          tx,
          invitation.organizationId
        );
        if (workspace.suspendedAt)
          throw new ForbiddenException('This workspace is suspended');
        const claimed = await tx.workspaceOwnerInvitation.updateMany({
          where: {
            id: invitation.id,
            consumedAt: null,
            expiresAt: { gt: new Date() },
          },
          data: { consumedAt: new Date() },
        });
        if (!claimed.count)
          throw new NotFoundException('This invitation is invalid or expired');

        let userId = sessionUserId;
        if (userId) {
          const user = await tx.user.findFirst({
            where: {
              id: userId,
              email: { equals: invitation.email, mode: 'insensitive' },
              activated: true,
              deletedAt: null,
            },
            select: { id: true },
          });
          if (!user)
            throw new ForbiddenException(
              'Sign in with the email this invitation was sent to'
            );
        } else {
          const existingAccount = await tx.user.findFirst({
            where: { email: { equals: invitation.email, mode: 'insensitive' } },
            select: { id: true },
          });
          if (existingAccount)
            throw new UnauthorizedException(
              'Sign in to your existing account, then open the invitation again'
            );
          if (!dto.password || Buffer.byteLength(dto.password) > 72) {
            throw new BadRequestException(
              'Enter a password between 12 characters and 72 bytes'
            );
          }
          const user = await tx.user.create({
            data: {
              email: invitation.email,
              password: AuthService.hashPassword(dto.password),
              providerName: 'LOCAL',
              activated: true,
              timezone: 0,
            },
            select: { id: true },
          });
          userId = user.id;
        }

        await tx.userOrganization.upsert({
          where: {
            userId_organizationId: { userId, organizationId: workspace.id },
          },
          create: { userId, organizationId: workspace.id, role: 'SUPERADMIN' },
          update: { role: 'SUPERADMIN', disabled: false },
        });
        await this.audit(tx, workspace.id, userId, 'owner.accepted', {});
        return {
          workspace: workspace.workspaceSlug || workspace.id,
          signIn: !sessionUserId,
        };
      });
    } catch (error) {
      this.rethrowDuplicate(
        error,
        'An account already exists. Sign in and open the invitation again.'
      );
    }
  }

  private async lockWorkspace(tx: Prisma.TransactionClient, id: string) {
    const updated = await tx.organization.updateMany({
      where: { id, deletedAt: null },
      data: { updatedAt: new Date() },
    });
    if (!updated.count) throw new NotFoundException('Workspace not found');
    return tx.organization.findUniqueOrThrow({
      where: { id },
      select: { id: true, workspaceSlug: true, suspendedAt: true },
    });
  }

  private manualPlan(dto: WorkspacePlanDto) {
    return {
      provider: 'manual',
      subscriptionTier: dto.tier,
      period: dto.period,
      totalChannels: dto.channelLimit,
    };
  }

  private async issueInvite(
    tx: Prisma.TransactionClient,
    actorId: string,
    organizationId: string,
    ownerEmail: string
  ) {
    const email = ownerEmail.trim().toLowerCase();
    const token = randomBytes(32).toString('hex');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);
    await tx.workspaceOwnerInvitation.updateMany({
      where: {
        organizationId,
        email,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { expiresAt: now },
    });
    await tx.workspaceOwnerInvitation.create({
      data: { organizationId, email, expiresAt, tokenHash: tokenHash(token) },
    });
    await this.audit(tx, organizationId, actorId, 'owner.invited', { email });
    return { path: '/workspace-invite#' + token, expiresAt };
  }

  private audit(
    tx: Prisma.TransactionClient,
    organizationId: string,
    actorId: string,
    action: string,
    detail: Prisma.InputJsonObject
  ) {
    return tx.workspaceManagementEvent.create({
      data: { organizationId, actorId, action, detail },
    });
  }

  private rethrowDuplicate(error: unknown, message: string): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException(message);
    }
    throw error;
  }
}
