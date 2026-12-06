import { BusStatus, PrismaClient, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';

if (!process.env.DATABASE_URL) {
  try {
    process.loadEnvFile('../../.env');
  } catch {
    // Ignore when .env is provided via environment or apps/api/.env
  }
}

const prisma = new PrismaClient();

// Deterministic UUID helper so repeated seed runs are safely idempotent
function detId(prefix: string, index: number): string {
  const hex = index.toString(16).padStart(12, '0');
  return `${prefix}-0000-4000-8000-${hex}`;
}

async function main(): Promise<void> {
  console.log('Seeding STFMS demo database (D0 foundation)...');

  const demoPasswordHash = await argon2.hash('Sameer@123');
  const currentYear = 2026;

  // 1. Branches (2) & Leave Policies
  const branchDefs = [
    {
      id: detId('10000000', 1),
      name: 'Pune East',
      city: 'Pune',
      address: 'Viman Nagar Depot, Pune 411014',
    },
    {
      id: detId('10000000', 2),
      name: 'Pune West',
      city: 'Pune',
      address: 'Kothrud Depot, Pune 411038',
    },
  ];

  for (const b of branchDefs) {
    await prisma.branch.upsert({
      where: { id: b.id },
      update: { name: b.name, city: b.city, address: b.address },
      create: b,
    });

    await prisma.leavePolicy.upsert({
      where: { branchId: b.id },
      update: {},
      create: {
        branchId: b.id,
        paidPerYear: 12,
        minAdvanceDays: 1,
      },
    });
  }

  // 2. Shifts (1 morning shift per branch)
  const shifts: string[] = [];
  for (let i = 0; i < branchDefs.length; i++) {
    const shiftId = detId('11000000', i + 1);
    await prisma.shift.upsert({
      where: { id: shiftId },
      update: {},
      create: {
        id: shiftId,
        branchId: branchDefs[i].id,
        name: 'Morning School Shift',
        startTime: '06:30',
        endTime: '14:30',
        graceMin: 30,
      },
    });
    shifts.push(shiftId);
  }

  // 3. Main Admin (1)
  await prisma.user.upsert({
    where: { phone: '+919000000001' },
    update: {},
    create: {
      id: detId('20000000', 1),
      branchId: branchDefs[0].id,
      role: UserRole.MAIN_ADMIN,
      name: 'Sameer Kulkarni (Owner)',
      phone: '+919000000001',
      email: 'owner@sameertravels.in',
      passwordHash: demoPasswordHash,
      isActive: true,
    },
  });

  // 4. Branch Admins (2) & Supervisors (4)
  const supervisorsByBranch: Record<string, string[]> = {
    [branchDefs[0].id]: [],
    [branchDefs[1].id]: [],
  };

  let adminSeq = 10;
  for (let bIdx = 0; bIdx < branchDefs.length; bIdx++) {
    const branch = branchDefs[bIdx];
    adminSeq++;
    await prisma.user.upsert({
      where: { phone: `+9190000000${adminSeq}` },
      update: {},
      create: {
        id: detId('20000000', adminSeq),
        branchId: branch.id,
        role: UserRole.BRANCH_ADMIN,
        name: `Branch Admin ${branch.name}`,
        phone: `+9190000000${adminSeq}`,
        email: `admin.${bIdx === 0 ? 'east' : 'west'}@sameertravels.in`,
        passwordHash: demoPasswordHash,
        isActive: true,
      },
    });

    for (let s = 1; s <= 2; s++) {
      adminSeq++;
      const supId = detId('20000000', adminSeq);
      await prisma.user.upsert({
        where: { phone: `+9190000000${adminSeq}` },
        update: {},
        create: {
          id: supId,
          branchId: branch.id,
          role: UserRole.SUPERVISOR,
          name: `Supervisor ${branch.name} #${s}`,
          phone: `+9190000000${adminSeq}`,
          email: `sup${s}.${bIdx === 0 ? 'east' : 'west'}@sameertravels.in`,
          passwordHash: demoPasswordHash,
          isActive: true,
        },
      });
      supervisorsByBranch[branch.id].push(supId);
    }
  }

  // 5. Schools (10) & Geofences (10)
  const schoolNames = [
    'Anuj School',
    'Vidya Niketan',
    'Delhi Public School',
    'Symbiosis Primary',
    'Bishop School',
    'MIT Junior High',
    'Bharati Vidyapeeth',
    'St. Xavier High',
    'Modern Public School',
    'National Model School',
  ];

  const schoolsData = schoolNames.map((name, i) => {
    const branch = branchDefs[i < 5 ? 0 : 1];
    return {
      id: detId('30000000', i + 1),
      branchId: branch.id,
      name,
      contactPerson: `Coordinator ${name}`,
      phone: `+9198220001${String(i).padStart(2, '0')}`,
      address: `Campus Road ${i + 1}, ${branch.city}`,
      geofenceId: detId('31000000', i + 1),
      lat: 18.5204 + i * 0.008,
      lng: 73.8567 + i * 0.008,
    };
  });

  await prisma.school.createMany({
    data: schoolsData.map(({ id, branchId, name, contactPerson, phone, address }) => ({
      id,
      branchId,
      name,
      contactPerson,
      phone,
      address,
    })),
    skipDuplicates: true,
  });

  await prisma.geofence.createMany({
    data: schoolsData.map((s) => ({
      id: s.geofenceId,
      branchId: s.branchId,
      schoolId: s.id,
      name: `${s.name} Gate`,
      lat: s.lat,
      lng: s.lng,
      radiusM: 100,
      isActive: true,
    })),
    skipDuplicates: true,
  });

  // 6. Buses (20) & Routes (20)
  const routesData = Array.from({ length: 20 }, (_, i) => {
    const school = schoolsData[Math.floor(i / 2)];
    return {
      busId: detId('40000000', i + 1),
      routeId: detId('41000000', i + 1),
      branchId: school.branchId,
      schoolId: school.id,
      geofenceId: school.geofenceId,
      regNo: `MH12AB${1230 + i}`,
      model: i % 2 === 0 ? 'Tata Starbus 40' : 'Ashok Leyland Sunshine',
      odometerKm: 42000 + i * 1100,
      routeName: `${school.name} - R${(i % 2) + 1}`,
    };
  });

  await prisma.bus.createMany({
    data: routesData.map((r) => ({
      id: r.busId,
      branchId: r.branchId,
      regNo: r.regNo,
      model: r.model,
      capacity: 40,
      status: BusStatus.ACTIVE,
      odometerKm: r.odometerKm,
    })),
    skipDuplicates: true,
  });

  await prisma.route.createMany({
    data: routesData.map((r) => ({
      id: r.routeId,
      branchId: r.branchId,
      schoolId: r.schoolId,
      name: r.routeName,
      pickupTime: '06:45',
      dropTime: '14:00',
      busId: r.busId,
    })),
    skipDuplicates: true,
  });

  // 7. Staff (40: 20 Drivers, 15 Conductors, 5 Attendants)
  const staffRoles: UserRole[] = [
    ...Array<UserRole>(20).fill(UserRole.DRIVER),
    ...Array<UserRole>(15).fill(UserRole.CONDUCTOR),
    ...Array<UserRole>(5).fill(UserRole.ATTENDANT),
  ];

  const staffRows = staffRoles.map((role, i) => {
    const route = routesData[i % routesData.length];
    const userId = detId('50000000', i + 1);
    const branchSupList = supervisorsByBranch[route.branchId];
    return {
      userId,
      branchId: route.branchId,
      role,
      name: `${role.charAt(0) + role.slice(1).toLowerCase()} ${i + 1}`,
      phone: `+91981100${String(1000 + i)}`,
      supervisorId: branchSupList[i % branchSupList.length],
      licenseNo: role === UserRole.DRIVER ? `MH12202100${1000 + i}` : null,
      monthlySalaryPaise:
        role === UserRole.DRIVER ? 2300000 : role === UserRole.CONDUCTOR ? 1700000 : 1400000,
      geofenceId: route.geofenceId,
      shiftId: route.branchId === branchDefs[0].id ? shifts[0] : shifts[1],
      busId: route.busId,
      routeId: route.routeId,
      userShiftId: detId('51000000', i + 1),
      assignmentId: detId('52000000', i + 1),
    };
  });

  await prisma.user.createMany({
    data: staffRows.map((s) => ({
      id: s.userId,
      branchId: s.branchId,
      role: s.role,
      name: s.name,
      phone: s.phone,
      supervisorId: s.supervisorId,
      isActive: true,
    })),
    skipDuplicates: true,
  });

  await prisma.staffProfile.createMany({
    data: staffRows.map((s) => ({
      userId: s.userId,
      licenseNo: s.licenseNo,
      monthlySalaryPaise: s.monthlySalaryPaise,
      overtimeRatePaise: 10000,
      weeklyOffDay: 0,
    })),
    skipDuplicates: true,
  });

  await prisma.leaveBalance.createMany({
    data: staffRows.map((s) => ({
      userId: s.userId,
      year: currentYear,
      paidTotal: 12,
      paidUsed: 0,
    })),
    skipDuplicates: true,
  });

  await prisma.staffGeofence.createMany({
    data: staffRows.map((s) => ({
      userId: s.userId,
      geofenceId: s.geofenceId,
    })),
    skipDuplicates: true,
  });

  await prisma.userShift.createMany({
    data: staffRows.map((s) => ({
      id: s.userShiftId,
      userId: s.userId,
      shiftId: s.shiftId,
      effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
    })),
    skipDuplicates: true,
  });

  await prisma.assignment.createMany({
    data: staffRows.map((s) => ({
      id: s.assignmentId,
      userId: s.userId,
      busId: s.busId,
      routeId: s.routeId,
      effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
    })),
    skipDuplicates: true,
  });

  // 8. Students (300: 30 per school)
  await prisma.student.createMany({
    data: Array.from({ length: 300 }, (_, i) => {
      const route = routesData[i % routesData.length];
      return {
        id: detId('60000000', i + 1),
        schoolId: route.schoolId,
        routeId: route.routeId,
        name: `Student ${i + 1}`,
        class: `${(i % 10) + 1}`,
        section: i % 2 === 0 ? 'A' : 'B',
        parentName: `Parent ${i + 1}`,
        parentPhone: `+91970000${String(1000 + i)}`,
        isActive: true,
      };
    }),
    skipDuplicates: true,
  });

  console.log('Seed completed: 2 branches, 10 schools, 20 buses/routes, 40 staff, 300 students.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
