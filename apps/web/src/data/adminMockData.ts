// Admin console demo data, used when Supabase is not configured (and in tests).
import type { AdminSnapshot } from '@/lib/adminData';
import { DEMO_ADMIN_KEY, DEMO_ADVISOR_KEY, DEMO_RELAYER_KEY } from './demoKeys';
import { DEMO_USERS, INITIAL_CAMPAIGNS, INITIAL_CLUBS } from './mockData';

const NEW_ADVISOR_KEY = '7b1f0e9a4c2d55e3b8a6f1c09d4e7a2b3c5d6e7f8091a2b3c4d5e6f7';

const minutesAgo = (now: number, minutes: number) => new Date(now - minutes * 60_000).toISOString();

export function mockAdminSnapshot(now = Date.now()): AdminSnapshot {
  const people = [
    ...DEMO_USERS.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, clubId: u.clubId ?? null, isDemo: true })),
    {
      id: 'user-nadeesha',
      name: 'Dr. Nadeesha Perera',
      email: 'nadeesha.p@uom.lk',
      role: 'advisor' as const,
      clubId: 'engsoc',
      isDemo: false,
    },
  ];

  return {
    people,
    clubs: Object.values(INITIAL_CLUBS).map((c) => ({ id: c.id, name: c.name })),
    registry: {
      utxoRef: `${'5e'.repeat(32)}#0`,
      admins: [DEMO_ADMIN_KEY],
      threshold: 1,
      relayer: DEMO_RELAYER_KEY,
      advisors: [DEMO_ADVISOR_KEY],
      syncedAt: minutesAgo(now, 0.3),
    },
    proofs: [
      {
        profileId: 'user-advisor',
        checkState: 'valid',
        note: null,
        keyHash: DEMO_ADVISOR_KEY,
        provenKeyHash: DEMO_ADVISOR_KEY,
        submittedAt: minutesAgo(now, 60 * 24 * 3),
        provenAt: minutesAgo(now, 60 * 24 * 3),
      },
      {
        profileId: 'user-admin',
        checkState: 'valid',
        note: null,
        keyHash: DEMO_ADMIN_KEY,
        provenKeyHash: DEMO_ADMIN_KEY,
        submittedAt: minutesAgo(now, 60 * 24 * 4),
        provenAt: minutesAgo(now, 60 * 24 * 4),
      },
      {
        profileId: 'user-nadeesha',
        checkState: 'valid',
        note: null,
        keyHash: NEW_ADVISOR_KEY,
        provenKeyHash: NEW_ADVISOR_KEY,
        submittedAt: minutesAgo(now, 40),
        provenAt: minutesAgo(now, 39),
      },
    ],
    changes: [],
    requests: [
      {
        id: 'req-1',
        kind: 'recheck_settlement',
        campaignId: 'sinhala-speech-dataset',
        milestoneId: 'ss-m1',
        state: 'done',
        result: { settled: true, detail: 'The escrow moved on to milestone 2.' },
        requestedBy: 'user-admin',
        createdAt: minutesAgo(now, 60 * 26),
        finishedAt: minutesAgo(now, 60 * 26 - 1),
      },
    ],
    relayer: {
      seenAt: minutesAgo(now, 0.2),
      chain: 'cardano-preprod',
      address: 'addr_test1vqp5n8tsagln2u3r6mny2fqunmqv0xk8fssl9pmm6meytjc0zxkq3',
      lovelace: 84_200_000,
      collateral: true,
      voteServiceOk: true,
      dueForRefund: [],
      lastError: null,
    },
    advisorRequests: [],
    clubRequests: [],
    actions: [
      {
        id: 2,
        adminId: 'user-admin',
        action: 'recheck_settlement',
        target: 'sinhala-speech-dataset/ss-m1',
        detail: null,
        createdAt: minutesAgo(now, 60 * 26),
      },
      {
        id: 1,
        adminId: 'user-admin',
        action: 'registry_add',
        target: 'user-advisor',
        detail: { key_hash: DEMO_ADVISOR_KEY },
        createdAt: minutesAgo(now, 60 * 24 * 3),
      },
    ],
    pipeline: INITIAL_CAMPAIGNS.flatMap((c, i) =>
      c.milestones.map((m) => ({
        campaignId: c.id,
        campaignTitle: c.title,
        campaignCreatedAt: minutesAgo(now, 60 * 24 * (i + 3)),
        approval: c.approval ?? 'live',
        milestoneId: m.id,
        number: m.number,
        title: m.title,
        status: m.status,
        votingDays: m.votingDays,
        votingOpenedAt: m.status === 'voting' ? minutesAgo(now, 60 * 24 * 2) : null,
        settlementState: m.status === 'released' || m.status === 'failed' ? ('done' as const) : null,
        settlementPassed: m.status === 'released' ? true : m.status === 'failed' ? false : null,
        settlementStartedAt: null,
        midnightTxId: null,
        cardanoTxHash: null,
        settledAt: null,
      })),
    ),
  };
}
