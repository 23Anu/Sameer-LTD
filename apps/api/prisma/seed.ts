import {
  AttendanceDayStatus,
  AttendanceSource,
  BusStatus,
  DocumentOwnerType,
  LeaveStatus,
  LeaveType,
  PrismaClient,
  UserRole,
  VerificationStatus,
} from '@prisma/client';
import * as argon2 from 'argon2';

if (!process.env.DATABASE_URL) {
  try {
    process.loadEnvFile('../../.env');
  } catch {
    // Ignore when .env is provided via environment or apps/api/.env
  }
}

const prisma = new PrismaClient();
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function detId(prefix: string, index: number): string {
  const hex = index.toString(16).padStart(12, '0');
  return `${prefix}-0000-4000-8000-${hex}`;
}

function getIstDateOnly(offsetDays = 0): Date {
  const now = new Date();
  const istShifted = new Date(now.getTime() + IST_OFFSET_MS + offsetDays * 86_400_000);
  const yyyy = istShifted.getUTCFullYear();
  const mm = String(istShifted.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(istShifted.getUTCDate()).padStart(2, '0');
  return new Date(`${yyyy}-${mm}-${dd}T00:00:00.000Z`);
}

function istTimestampOnDate(dateOnlyUtc: Date, hhmm: string): Date {
  const dateStr = dateOnlyUtc.toISOString().slice(0, 10);
  return new Date(`${dateStr}T${hhmm}:00.000+05:30`);
}

async function main(): Promise<void> {
  console.log('Seeding STFMS demo database (Pune, D2 dataset, D6 skipped)...');

  const demoPasswordHash = await argon2.hash(process.env.DEMO_SEED_PASSWORD ?? 'Sameer@123');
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

  // 2. Shifts (06:30 - 14:30 IST; never 07:00-09:30 so <4h HALF_DAY is not triggered)
  const shifts: string[] = [];
  for (let i = 0; i < branchDefs.length; i++) {
    const shiftId = detId('11000000', i + 1);
    await prisma.shift.upsert({
      where: { id: shiftId },
      update: { startTime: '06:30', endTime: '14:30', graceMin: 30 },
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
  const mainAdminId = detId('20000000', 1);
  await prisma.user.upsert({
    where: { phone: '+919000000001' },
    update: { name: 'Sameer Kulkarni (Owner)', email: 'owner@sameertravels.in', passwordHash: demoPasswordHash },
    create: {
      id: mainAdminId,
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
      update: { name: `Branch Admin ${branch.name}`, passwordHash: demoPasswordHash },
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
        update: { name: `Supervisor ${branch.name} #${s}`, passwordHash: demoPasswordHash },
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

  // 5. Schools (10: 5 Pune East, 5 Pune West) with exact bus distribution (3,3,2,2,2,2,2,2,1,1 = 20)
  const schoolConfigs = [
    { name: 'Anuj School', branchIdx: 0, buses: 3, lat: 18.5204, lng: 73.8567 },
    { name: 'Silver Oak Academy', branchIdx: 0, buses: 3, lat: 18.5679, lng: 73.9143 },
    { name: 'Pune Central School', branchIdx: 0, buses: 2, lat: 18.5362, lng: 73.8939 },
    { name: 'Lotus Valley School', branchIdx: 0, buses: 2, lat: 18.5521, lng: 73.9348 },
    { name: 'Sunrise Public School', branchIdx: 0, buses: 2, lat: 18.5089, lng: 73.9259 },
    { name: 'Greenfield Academy', branchIdx: 1, buses: 2, lat: 18.5074, lng: 73.8077 },
    { name: 'Vidya Niketan', branchIdx: 1, buses: 2, lat: 18.5196, lng: 73.8153 },
    { name: 'Horizon International', branchIdx: 1, buses: 2, lat: 18.559, lng: 73.7868 },
    { name: 'Sharda Vidya Mandir', branchIdx: 1, buses: 1, lat: 18.4967, lng: 73.8211 },
    { name: 'Little Steps School', branchIdx: 1, buses: 1, lat: 18.5314, lng: 73.8446 },
  ];

  const schoolsData = schoolConfigs.map((cfg, i) => {
    const branch = branchDefs[cfg.branchIdx];
    return {
      id: detId('30000000', i + 1),
      branchId: branch.id,
      name: cfg.name,
      contactPerson: `Coordinator ${cfg.name}`,
      phone: `+9198220001${String(i).padStart(2, '0')}`,
      address: `Campus Road ${i + 1}, ${branch.city}`,
      geofenceId: detId('31000000', i + 1),
      lat: cfg.lat,
      lng: cfg.lng,
      busesCount: cfg.buses,
    };
  });

  for (const s of schoolsData) {
    await prisma.school.upsert({
      where: { id: s.id },
      update: {
        branchId: s.branchId,
        name: s.name,
        contactPerson: s.contactPerson,
        phone: s.phone,
        address: s.address,
      },
      create: {
        id: s.id,
        branchId: s.branchId,
        name: s.name,
        contactPerson: s.contactPerson,
        phone: s.phone,
        address: s.address,
      },
    });

    await prisma.geofence.upsert({
      where: { id: s.geofenceId },
      update: {
        branchId: s.branchId,
        schoolId: s.id,
        name: `${s.name} Gate`,
        lat: s.lat,
        lng: s.lng,
      },
      create: {
        id: s.geofenceId,
        branchId: s.branchId,
        schoolId: s.id,
        name: `${s.name} Gate`,
        lat: s.lat,
        lng: s.lng,
        radiusM: 100,
        isActive: true,
      },
    });
  }

  // 6. Buses (20) & Routes (20) following (3,3,2,2,2,2,2,2,1,1)
  const routesData: Array<{
    busId: string;
    routeId: string;
    branchId: string;
    schoolId: string;
    geofenceId: string;
    regNo: string;
    model: string;
    odometerKm: number;
    routeName: string;
  }> = [];

  let busCounter = 0;
  for (const s of schoolsData) {
    for (let rIdx = 1; rIdx <= s.busesCount; rIdx++) {
      const busId = detId('40000000', busCounter + 1);
      const routeId = detId('41000000', busCounter + 1);
      routesData.push({
        busId,
        routeId,
        branchId: s.branchId,
        schoolId: s.id,
        geofenceId: s.geofenceId,
        regNo: `MH12AB${1230 + busCounter}`,
        model: busCounter % 2 === 0 ? 'Tata Starbus 40' : 'Ashok Leyland Sunshine',
        odometerKm: 42000 + busCounter * 1100,
        routeName: `${s.name} - R${rIdx}`,
      });
      busCounter++;
    }
  }

  for (const r of routesData) {
    await prisma.bus.upsert({
      where: { id: r.busId },
      update: { branchId: r.branchId, regNo: r.regNo, model: r.model },
      create: {
        id: r.busId,
        branchId: r.branchId,
        regNo: r.regNo,
        model: r.model,
        capacity: 40,
        status: BusStatus.ACTIVE,
        odometerKm: r.odometerKm,
      },
    });

    await prisma.route.upsert({
      where: { id: r.routeId },
      update: { branchId: r.branchId, schoolId: r.schoolId, name: r.routeName, busId: r.busId },
      create: {
        id: r.routeId,
        branchId: r.branchId,
        schoolId: r.schoolId,
        name: r.routeName,
        pickupTime: '06:45',
        dropTime: '14:00',
        busId: r.busId,
      },
    });
  }

  // 7. Staff (40: 20 Drivers [1 per route], 15 Conductors, 5 Attendants) with Indian names
  const driverNames = [
    'Ravi Sharma',
    'Imran Khan',
    'Mahesh Verma',
    'Suresh Patil',
    'Rajesh Deshmukh',
    'Amit Kulkarni',
    'Vikram Jadhav',
    'Deepak Shinde',
    'Prakash Pawar',
    'Santosh More',
    'Nitin Bhosale',
    'Ganesh Gaikwad',
    'Kiran Chavan',
    'Manoj Sawant',
    'Vinod Kale',
    'Ashok Mane',
    'Ramesh Joshi',
    'Sanjay Gokhale',
    'Pankaj Salunkhe',
    'Rahul Nikam',
  ];
  const conductorNames = [
    'Sunil Yadav',
    'Sachin Kamble',
    'Anil Raut',
    'Vijay Thorat',
    'Manish Tiwari',
    'Harish Bapat',
    'Yogesh Sonawane',
    'Rakesh Nair',
    'Dinesh Kadam',
    'Pravin Salvi',
    'Nilesh Thakur',
    'Sameer Shaikh',
    'Tushar Jagtap',
    'Milind Phadke',
    'Ajay Suryavanshi',
  ];
  const attendantNames = [
    'Sunita Devi',
    'Rekha Deshpande',
    'Kavita Mane',
    'Pooja Kulkarni',
    'Meena Jadhav',
  ];

  const staffMeta: Array<{ role: UserRole; name: string }> = [
    ...driverNames.map((name) => ({ role: UserRole.DRIVER, name })),
    ...conductorNames.map((name) => ({ role: UserRole.CONDUCTOR, name })),
    ...attendantNames.map((name) => ({ role: UserRole.ATTENDANT, name })),
  ];

  const staffRows = staffMeta.map((meta, i) => {
    const route = routesData[i % routesData.length];
    const userId = detId('50000000', i + 1);
    const branchSupList = supervisorsByBranch[route.branchId];
    return {
      userId,
      branchId: route.branchId,
      role: meta.role,
      name: meta.name,
      phone: `+91981100${String(1000 + i)}`,
      supervisorId: branchSupList[i % branchSupList.length],
      licenseNo: meta.role === UserRole.DRIVER ? `MH12202100${1000 + i}` : null,
      monthlySalaryPaise:
        meta.role === UserRole.DRIVER ? 2300000 : meta.role === UserRole.CONDUCTOR ? 1700000 : 1400000,
      geofenceId: route.geofenceId,
      shiftId: route.branchId === branchDefs[0].id ? shifts[0] : shifts[1],
      busId: route.busId,
      routeId: route.routeId,
      userShiftId: detId('51000000', i + 1),
      assignmentId: detId('52000000', i + 1),
    };
  });

  for (const s of staffRows) {
    await prisma.user.upsert({
      where: { id: s.userId },
      update: { branchId: s.branchId, role: s.role, name: s.name, supervisorId: s.supervisorId },
      create: {
        id: s.userId,
        branchId: s.branchId,
        role: s.role,
        name: s.name,
        phone: s.phone,
        supervisorId: s.supervisorId,
        isActive: true,
      },
    });
  }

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

  await prisma.staffGeofence.deleteMany({
    where: { userId: { in: staffRows.map((s) => s.userId) } },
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

  for (const s of staffRows) {
    await prisma.assignment.upsert({
      where: { id: s.assignmentId },
      update: { busId: s.busId, routeId: s.routeId },
      create: {
        id: s.assignmentId,
        userId: s.userId,
        busId: s.busId,
        routeId: s.routeId,
        effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
      },
    });
  }

  // 8. Documents (relative to seed run date in IST) for Dashboard Alerts
  const docSeeds = [
    {
      id: detId('70000000', 1),
      ownerType: DocumentOwnerType.STAFF,
      ownerId: staffRows[0].userId, // Ravi Sharma (overdue)
      docType: 'Driving License',
      fileKey: 'docs/seed/ravi-sharma-license.pdf',
      expiryDate: getIstDateOnly(-5),
    },
    {
      id: detId('70000000', 2),
      ownerType: DocumentOwnerType.BUS,
      ownerId: routesData[0].busId, // MH12AB1230 (3 days)
      docType: 'Bus Insurance',
      fileKey: 'docs/seed/mh12ab1230-insurance.pdf',
      expiryDate: getIstDateOnly(3),
    },
    {
      id: detId('70000000', 3),
      ownerType: DocumentOwnerType.STAFF,
      ownerId: staffRows[1].userId, // Imran Khan (7 days)
      docType: 'Driving License',
      fileKey: 'docs/seed/imran-khan-license.pdf',
      expiryDate: getIstDateOnly(7),
    },
    {
      id: detId('70000000', 4),
      ownerType: DocumentOwnerType.BUS,
      ownerId: routesData[1].busId, // MH12AB1231 (14 days)
      docType: 'Bus Insurance',
      fileKey: 'docs/seed/mh12ab1231-insurance.pdf',
      expiryDate: getIstDateOnly(14),
    },
    {
      id: detId('70000000', 5),
      ownerType: DocumentOwnerType.STAFF,
      ownerId: staffRows[2].userId, // Mahesh Verma (22 days)
      docType: 'Driving License',
      fileKey: 'docs/seed/mahesh-verma-license.pdf',
      expiryDate: getIstDateOnly(22),
    },
    {
      id: detId('70000000', 6),
      ownerType: DocumentOwnerType.BUS,
      ownerId: routesData[2].busId, // MH12AB1232 (healthy, >30 days)
      docType: 'Fitness Certificate',
      fileKey: 'docs/seed/mh12ab1232-fitness.pdf',
      expiryDate: getIstDateOnly(90),
    },
  ];

  for (const d of docSeeds) {
    await prisma.document.upsert({
      where: { id: d.id },
      update: { expiryDate: d.expiryDate, ownerId: d.ownerId, docType: d.docType },
      create: {
        ...d,
        uploadedBy: mainAdminId,
      },
    });
  }

  // 9. Attendance history (past 25 days) + Today's PENDING/APPROVED/REJECTED rows (skipping Ravi Sharma today so D3 live check-in works)
  const historyRows: Array<{
    userId: string;
    date: Date;
    geofenceId: string;
    checkInAt: Date;
    checkInLat: number;
    checkInLng: number;
    checkInAccuracyM: number;
    checkInDistanceM: number;
    checkOutAt: Date;
    checkOutLat: number;
    checkOutLng: number;
    checkOutAccuracyM: number;
    checkOutDistanceM: number;
    deviceId: string;
    source: AttendanceSource;
    dayStatus: AttendanceDayStatus;
    verification: VerificationStatus;
    verifiedBy: string;
    verifiedAt: Date;
    flags: string[];
  }> = [];

  for (let dayOffset = -25; dayOffset <= -1; dayOffset++) {
    const dateOnly = getIstDateOnly(dayOffset);
    if (dateOnly.getUTCDay() === 0) continue; // skip Sunday weekly off

    for (let sIdx = 0; sIdx < staffRows.length; sIdx++) {
      const s = staffRows[sIdx];
      const school = schoolsData[sIdx % schoolsData.length];
      const isLate = (sIdx + Math.abs(dayOffset)) % 9 === 0;
      const inTime = isLate ? '07:08' : '06:26';
      historyRows.push({
        userId: s.userId,
        date: dateOnly,
        geofenceId: s.geofenceId,
        checkInAt: istTimestampOnDate(dateOnly, inTime),
        checkInLat: school.lat,
        checkInLng: school.lng,
        checkInAccuracyM: 12,
        checkInDistanceM: 28 + (sIdx % 25),
        checkOutAt: istTimestampOnDate(dateOnly, '14:32'),
        checkOutLat: school.lat,
        checkOutLng: school.lng,
        checkOutAccuracyM: 14,
        checkOutDistanceM: 32 + (sIdx % 20),
        deviceId: `seed-device-${sIdx + 1}`,
        source: AttendanceSource.APP,
        dayStatus: isLate ? AttendanceDayStatus.LATE : AttendanceDayStatus.PRESENT,
        verification: VerificationStatus.APPROVED,
        verifiedBy: s.supervisorId,
        verifiedAt: istTimestampOnDate(dateOnly, '15:00'),
        flags: isLate ? ['LATE'] : [],
      });
    }
  }

  await prisma.attendance.createMany({
    data: historyRows,
    skipDuplicates: true,
  });

  // Today's attendance rows (Drivers #2-#7 + Conductors #21-#22) -> keeps Driver #1 Ravi Sharma un-punched for D3 demo
  const todayIst = getIstDateOnly(0);
  const todaySamples = [
    { idx: 1, inTime: '06:28', outTime: null, dist: 34, status: VerificationStatus.PENDING, dayStatus: AttendanceDayStatus.PRESENT, flags: [] },
    { idx: 2, inTime: '07:06', outTime: null, dist: 62, status: VerificationStatus.PENDING, dayStatus: AttendanceDayStatus.LATE, flags: ['LATE'] },
    { idx: 3, inTime: '06:24', outTime: null, dist: 19, status: VerificationStatus.PENDING, dayStatus: AttendanceDayStatus.PRESENT, flags: [] },
    { idx: 4, inTime: '06:41', outTime: null, dist: 45, status: VerificationStatus.PENDING, dayStatus: AttendanceDayStatus.PRESENT, flags: [] },
    { idx: 5, inTime: '07:12', outTime: null, dist: 78, status: VerificationStatus.PENDING, dayStatus: AttendanceDayStatus.LATE, flags: ['LATE'] },
    { idx: 20, inTime: '06:29', outTime: null, dist: 41, status: VerificationStatus.PENDING, dayStatus: AttendanceDayStatus.PRESENT, flags: [] },
    { idx: 6, inTime: '06:22', outTime: '14:31', dist: 25, status: VerificationStatus.APPROVED, dayStatus: AttendanceDayStatus.PRESENT, flags: [] },
    { idx: 7, inTime: '06:27', outTime: '14:35', dist: 38, status: VerificationStatus.APPROVED, dayStatus: AttendanceDayStatus.PRESENT, flags: [] },
    { idx: 21, inTime: '06:55', outTime: null, dist: 88, status: VerificationStatus.REJECTED, dayStatus: AttendanceDayStatus.PRESENT, flags: [] },
  ];

  await prisma.attendance.createMany({
    data: todaySamples.map((sample) => {
      const s = staffRows[sample.idx];
      const school = schoolsData[sample.idx % schoolsData.length];
      return {
        userId: s.userId,
        date: todayIst,
        geofenceId: s.geofenceId,
        checkInAt: istTimestampOnDate(todayIst, sample.inTime),
        checkInLat: school.lat,
        checkInLng: school.lng,
        checkInAccuracyM: 15,
        checkInDistanceM: sample.dist,
        checkOutAt: sample.outTime ? istTimestampOnDate(todayIst, sample.outTime) : null,
        checkOutLat: sample.outTime ? school.lat : null,
        checkOutLng: sample.outTime ? school.lng : null,
        checkOutAccuracyM: sample.outTime ? 15 : null,
        checkOutDistanceM: sample.outTime ? sample.dist : null,
        deviceId: `seed-device-${sample.idx + 1}`,
        source: AttendanceSource.APP,
        dayStatus: sample.dayStatus,
        verification: sample.status,
        verifiedBy: sample.status !== VerificationStatus.PENDING ? s.supervisorId : null,
        verifiedAt: sample.status !== VerificationStatus.PENDING ? istTimestampOnDate(todayIst, '15:00') : null,
        rejectReason: sample.status === VerificationStatus.REJECTED ? 'Selfie blurred; re-verify at depot' : null,
        flags: sample.flags,
      };
    }),
    skipDuplicates: true,
  });

  // 10. Sample Approved Leave Today (2 attendants) so Dashboard "Leaves Today" KPI is realistic
  for (let i = 0; i < 2; i++) {
    const attendant = staffRows[35 + i];
    await prisma.leave.upsert({
      where: { id: detId('80000000', i + 1) },
      update: { fromDate: todayIst, toDate: todayIst, status: LeaveStatus.APPROVED },
      create: {
        id: detId('80000000', i + 1),
        userId: attendant.userId,
        type: LeaveType.CASUAL,
        fromDate: todayIst,
        toDate: todayIst,
        days: 1,
        reason: 'Family function in Pune',
        status: LeaveStatus.APPROVED,
        l1By: attendant.supervisorId,
        l1At: getIstDateOnly(-2),
      },
    });
  }

  // Note: D6 (students, fee plans, installments, payments, reminders) is deferred.
  console.log(
    'Seed completed: 2 branches (Pune East/West), 10 schools, 20 buses/routes, 40 staff, 6 docs, 1-month attendance + today queue (D6 skipped).',
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
