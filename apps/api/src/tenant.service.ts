import { HttpStatus, Injectable } from "@nestjs/common";
import { MemberRole } from "./generated/prisma/client";
import { AppException } from "./common";
import { PrismaService } from "./prisma.service";

const rank: Record<MemberRole, number> = {
  VIEWER: 1,
  EDITOR: 2,
  ADMIN: 3,
  OWNER: 4,
};

@Injectable()
export class TenantService {
  constructor(private readonly prisma: PrismaService) {}

  async requireOrganization(userId: string, organizationId: string, minimum: MemberRole) {
    const member = await this.prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      include: { organization: true },
    });
    if (!member) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "Organization not found.");
    if (rank[member.role] < rank[minimum]) {
      throw new AppException(HttpStatus.FORBIDDEN, "forbidden", "You do not have permission for this action.");
    }
    return member;
  }

  async requireProject(userId: string, projectId: string, minimum: MemberRole) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "Project not found.");
    await this.requireOrganization(userId, project.organizationId, minimum);
    return project;
  }

  async requireConfigurator(userId: string, configuratorId: string, minimum: MemberRole) {
    const configurator = await this.prisma.configurator.findUnique({ where: { id: configuratorId } });
    if (!configurator) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "Configurator not found.");
    await this.requireOrganization(userId, configurator.organizationId, minimum);
    return configurator;
  }
}
