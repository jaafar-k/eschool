import { Role } from '@prisma/client';
import { SchoolsService } from './schools.service';
import { AuthUser } from '../common/decorators';

describe('SchoolsService findAll school scoping (H4)', () => {
  const admin: AuthUser = {
    id: 'admin-1',
    email: 'admin@a.example.com',
    role: Role.ADMIN,
    schoolId: 'school-a',
    firstName: 'Ada',
    lastName: 'Min',
  };

  it('lists only the admin school', async () => {
    const prisma = {
      school: {
        findMany: jest.fn().mockResolvedValue([{ id: 'school-a', name: 'A' }]),
      },
    };
    const service = new SchoolsService(prisma as never);

    await service.findAll(admin);

    expect(prisma.school.findMany).toHaveBeenCalledWith({
      where: { id: 'school-a' },
      orderBy: { name: 'asc' },
    });
  });
});
