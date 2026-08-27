/**
 * Demonstration data for the Inter-Office Memo Management System.
 *
 * Creates two independent organizations. The second one exists specifically so
 * that tenant isolation can be demonstrated: signing in as an Acme user shows
 * none of North South University's memos, and vice versa (spec section 28.14).
 *
 * Run with:  npm run db:seed
 *
 * The script writes Prisma records directly rather than importing lib/workflow,
 * because those modules depend on the Next.js request context (cookies and
 * headers), which does not exist in a standalone script.
 */

import path from "node:path";
import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";
import type { Priority, StepType } from "../lib/generated/prisma/enums";

try {
  process.loadEnvFile(path.join(process.cwd(), ".env"));
} catch {
  // Real environment variables are already set.
}

const adapter = new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// Mirrors lib/password.ts so seeded accounts hash identically to real ones.
const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

async function hashPassword(plain: string): Promise<string> {
  const N = 16384;
  const r = 8;
  const p = 1;
  const salt = randomBytes(16);
  const derived = await scryptAsync(plain.normalize("NFKC"), salt, 64, {
    N,
    r,
    p,
    maxmem: 256 * 1024 * 1024,
  });
  return ["scrypt", N, r, p, salt.toString("base64"), derived.toString("base64")].join("$");
}

const DEMO_PASSWORD = "Passw0rd!2026";

/** Relative timestamps keep the seeded history looking recent whenever it runs. */
const now = Date.now();
const daysAgo = (days: number, hours = 0) =>
  new Date(now - days * 86_400_000 - hours * 3_600_000);

/**
 * Removes the demonstration organizations so the script can be run repeatedly.
 *
 * Deleting the Organization row alone is not enough. `WorkflowStep.assignee`
 * and a few other relations are deliberately `Restrict` rather than `Cascade`,
 * so that removing a user can never quietly erase the workflow history they
 * took part in. That protection also blocks the cascade from Organization, so
 * the dependent rows are removed here in explicit dependency order.
 *
 * Only the named organizations are touched; anything else in the database is
 * left alone.
 */
async function resetOrganizations(slugs: string[]): Promise<void> {
  const organizations = await prisma.organization.findMany({
    where: { slug: { in: slugs } },
    select: { id: true, slug: true },
  });
  if (organizations.length === 0) return;

  const organizationIds = organizations.map((o) => o.id);
  const users = await prisma.user.findMany({
    where: { organizationId: { in: organizationIds } },
    select: { id: true },
  });
  const userIds = users.map((u) => u.id);
  const orgFilter = { where: { organizationId: { in: organizationIds } } };
  const userFilter = { where: { userId: { in: userIds } } };

  // Leaves first, roots last.
  await prisma.auditLog.deleteMany(orgFilter);
  await prisma.notification.deleteMany(orgFilter);
  await prisma.delegation.deleteMany(orgFilter);
  await prisma.session.deleteMany(userFilter);
  await prisma.passwordResetToken.deleteMany(userFilter);

  await prisma.comment.deleteMany({ where: { memo: { organizationId: { in: organizationIds } } } });
  await prisma.memoVersion.deleteMany({ where: { memo: { organizationId: { in: organizationIds } } } });
  await prisma.workflowStep.deleteMany({ where: { memo: { organizationId: { in: organizationIds } } } });
  await prisma.attachment.deleteMany(orgFilter);
  await prisma.memo.deleteMany(orgFilter);

  await prisma.workflowTemplateStep.deleteMany({
    where: { template: { organizationId: { in: organizationIds } } },
  });
  await prisma.workflowTemplate.deleteMany(orgFilter);
  await prisma.memoCategory.deleteMany(orgFilter);

  await prisma.user.deleteMany({ where: { organizationId: { in: organizationIds } } });
  await prisma.department.deleteMany(orgFilter);
  await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });

  console.log(`Removed existing demonstration data for: ${organizations.map((o) => o.slug).join(", ")}`);
}

async function main() {
  console.log("Seeding demonstration data…");

  const passwordHash = await hashPassword(DEMO_PASSWORD);

  await resetOrganizations(["NSU", "ACME"]);

  // ================================================================ tenant 1
  const nsu = await prisma.organization.create({
    data: {
      name: "North South University",
      slug: "NSU",
      contactEmail: "registrar@nsu.demo",
      contactPhone: "+880 2 55668200",
      address: "Plot 15, Block B, Bashundhara, Dhaka 1229, Bangladesh",
      createdAt: daysAgo(120),
    },
  });

  const nsuDepartments = await Promise.all(
    [
      ["Administration", "Registrar's office, records and general administration"],
      ["Finance", "Budgets, disbursements and financial control"],
      ["Human Resources", "Recruitment, leave and staff welfare"],
      ["Procurement", "Purchasing, tendering and vendor management"],
      ["Information Technology", "Systems, network and user support"],
      ["Academic Affairs", "Curriculum, faculty and student academic matters"],
    ].map(([name, description]) =>
      prisma.department.create({
        data: { organizationId: nsu.id, name: name!, description, createdAt: daysAgo(120) },
      }),
    ),
  );

  const dept = (name: string) => nsuDepartments.find((d) => d.name === name)!;

  const nsuCategories = await Promise.all(
    [
      ["Administrative", "General administrative matters"],
      ["Financial", "Budget, expenditure and payment matters"],
      ["Procurement", "Purchase requests and vendor matters"],
      ["HR", "Staffing, leave and personnel matters"],
      ["Academic", "Teaching, curriculum and academic affairs"],
      ["Technical", "Technical and infrastructure matters"],
      ["General", "Anything that does not fit another category"],
    ].map(([name, description]) =>
      prisma.memoCategory.create({
        data: { organizationId: nsu.id, name: name!, description, createdAt: daysAgo(120) },
      }),
    ),
  );

  const cat = (name: string) => nsuCategories.find((c) => c.name === name)!;

  await Promise.all(
    [
      {
        name: "Purchase Request",
        description: "Employee → Department Head → Finance → Director",
        steps: [
          ["Department Head", "APPROVAL"],
          ["Finance", "APPROVAL"],
          ["Director", "APPROVAL"],
        ],
      },
      {
        name: "Leave Request",
        description: "Employee → Line Manager → HR",
        steps: [
          ["Line Manager", "APPROVAL"],
          ["HR", "APPROVAL"],
        ],
      },
      {
        name: "Procurement Request",
        description: "Requester → Department Head → Procurement → Finance → Director",
        steps: [
          ["Department Head", "APPROVAL"],
          ["Procurement", "REVIEW"],
          ["Finance", "APPROVAL"],
          ["Director", "APPROVAL"],
        ],
      },
    ].map((template) =>
      prisma.workflowTemplate.create({
        data: {
          organizationId: nsu.id,
          name: template.name,
          description: template.description,
          createdAt: daysAgo(120),
          steps: {
            create: template.steps.map(([label, stepType], index) => ({
              position: index,
              label: label!,
              stepType: stepType as StepType,
            })),
          },
        },
      }),
    ),
  );

  const people = [
    ["admin@nsu.demo", "Rashida Karim", "Registrar", "Administration", "ORG_ADMIN"],
    ["tanvir@nsu.demo", "Tanvir Ahmed", "Senior Lecturer", "Academic Affairs", "USER"],
    ["nusrat@nsu.demo", "Nusrat Jahan", "Head of Department", "Academic Affairs", "USER"],
    ["imran@nsu.demo", "Imran Hossain", "Finance Manager", "Finance", "USER"],
    ["sadia@nsu.demo", "Sadia Rahman", "Director of Operations", "Administration", "USER"],
    ["faisal@nsu.demo", "Faisal Alam", "Procurement Officer", "Procurement", "USER"],
    ["mehjabin@nsu.demo", "Mehjabin Chowdhury", "HR Manager", "Human Resources", "USER"],
  ] as const;

  const nsuUsers = await Promise.all(
    people.map(([email, name, designation, department, role]) =>
      prisma.user.create({
        data: {
          organizationId: nsu.id,
          email,
          passwordHash,
          name,
          designation,
          departmentId: dept(department).id,
          role,
          lastLoginAt: daysAgo(1, 3),
          createdAt: daysAgo(115),
        },
      }),
    ),
  );

  const who = (email: string) => nsuUsers.find((u) => u.email === email)!;

  const rashida = who("admin@nsu.demo");
  const tanvir = who("tanvir@nsu.demo");
  const nusrat = who("nusrat@nsu.demo");
  const imran = who("imran@nsu.demo");
  const sadia = who("sadia@nsu.demo");
  const faisal = who("faisal@nsu.demo");
  const mehjabin = who("mehjabin@nsu.demo");

  // ------------------------------------------------------------ memo helper
  type StepSpec = {
    assigneeId: string;
    label: string;
    stepType: StepType;
    status: "PENDING" | "ACTIVE" | "APPROVED" | "REJECTED" | "CHANGES_REQUESTED" | "REVIEWED" | "SKIPPED";
    comment?: string;
    actedAt?: Date;
  };

  let sequence = 0;

  async function createMemo(input: {
    subject: string;
    body: string;
    authorId: string;
    department: string;
    category: string;
    priority: Priority;
    status: "DRAFT" | "PENDING_REVIEW" | "PENDING_APPROVAL" | "CHANGES_REQUESTED" | "REJECTED" | "APPROVED";
    createdAt: Date;
    submittedAt?: Date;
    completedAt?: Date;
    lastActivityAt: Date;
    finalApproverId?: string;
    currentPosition?: number | null;
    versionNumber?: number;
    submissionCount?: number;
    steps?: StepSpec[];
  }) {
    sequence += 1;
    const memoNumber = `NSU-${new Date().getFullYear()}-${String(sequence).padStart(4, "0")}`;

    const memo = await prisma.memo.create({
      data: {
        organizationId: nsu.id,
        memoNumber,
        subject: input.subject,
        body: input.body,
        authorId: input.authorId,
        departmentId: dept(input.department).id,
        categoryId: cat(input.category).id,
        priority: input.priority,
        status: input.status,
        currentPosition: input.currentPosition ?? null,
        versionNumber: input.versionNumber ?? 1,
        submissionCount: input.submissionCount ?? 0,
        createdAt: input.createdAt,
        submittedAt: input.submittedAt ?? null,
        completedAt: input.completedAt ?? null,
        lastActivityAt: input.lastActivityAt,
        finalApproverId: input.finalApproverId ?? null,
        versions: {
          create: {
            versionNumber: 1,
            subject: input.subject,
            body: input.body,
            editedById: input.authorId,
            submissionNumber: input.submittedAt ? 1 : 0,
            createdAt: input.createdAt,
          },
        },
      },
    });

    if (input.steps?.length) {
      for (const [index, step] of input.steps.entries()) {
        await prisma.workflowStep.create({
          data: {
            memoId: memo.id,
            position: index,
            assigneeId: step.assigneeId,
            label: step.label,
            stepType: step.stepType,
            status: step.status,
            comment: step.comment ?? null,
            actedAt: step.actedAt ?? null,
            createdAt: input.submittedAt ?? input.createdAt,
          },
        });
      }
    }

    return memo;
  }

  // ---- 1. mid-workflow, urgent, with review step, attachment and comments
  const memo1 = await createMemo({
    subject: "Procurement of laboratory equipment for the Physics Lab",
    body: `## Background

The undergraduate Physics laboratory is operating with oscilloscopes purchased in 2014. Six of the twelve units have failed calibration this semester, which is now limiting the PHY 108L practical sessions to half capacity.

## Requested action

Approval is sought to procure the following, against the FY2026 laboratory development budget:

1. Digital storage oscilloscopes (100 MHz, 4-channel) — **6 units**
2. Programmable DC power supplies — **4 units**
3. Function generators (25 MHz) — **6 units**

## Estimated cost

The indicative total is **BDT 18,40,000**, inclusive of VAT and three-year warranty. Three vendor quotations are attached for comparison.

## Justification

Deferring this procurement past the current quarter would push delivery beyond the Spring 2027 semester, when laboratory demand rises by roughly 40 per cent following the intake increase.`,
    authorId: tanvir.id,
    department: "Academic Affairs",
    category: "Procurement",
    priority: "URGENT",
    status: "PENDING_APPROVAL",
    createdAt: daysAgo(9, 2),
    submittedAt: daysAgo(9),
    lastActivityAt: daysAgo(2, 4),
    currentPosition: 2,
    submissionCount: 1,
    steps: [
      {
        assigneeId: nusrat.id,
        label: "Department Head",
        stepType: "APPROVAL",
        status: "APPROVED",
        comment:
          "Endorsed. The calibration failures are documented in the lab register and this is a genuine constraint on practical teaching.",
        actedAt: daysAgo(7, 5),
      },
      {
        assigneeId: faisal.id,
        label: "Procurement",
        stepType: "REVIEW",
        status: "REVIEWED",
        comment:
          "Three quotations received and comparable. Vendor B is lowest at BDT 18,40,000 and meets the technical specification. No procurement objection.",
        actedAt: daysAgo(2, 4),
      },
      {
        assigneeId: imran.id,
        label: "Finance",
        stepType: "APPROVAL",
        status: "ACTIVE",
      },
      {
        assigneeId: sadia.id,
        label: "Director",
        stepType: "APPROVAL",
        status: "PENDING",
      },
    ],
  });

  await prisma.comment.createMany({
    data: [
      {
        memoId: memo1.id,
        authorId: nusrat.id,
        body: "Endorsed. The calibration failures are documented in the lab register and this is a genuine constraint on practical teaching.",
        type: "APPROVAL",
        createdAt: daysAgo(7, 5),
      },
      {
        memoId: memo1.id,
        authorId: imran.id,
        body: "Before I approve — is this coming from the FY2026 laboratory development line, or does it need a reallocation from the general equipment budget?",
        type: "GENERAL",
        createdAt: daysAgo(2, 1),
      },
      {
        memoId: memo1.id,
        authorId: tanvir.id,
        body: "Laboratory development line. There is BDT 22,00,000 remaining against it and no other commitment this quarter.",
        type: "GENERAL",
        createdAt: daysAgo(1, 20),
      },
      {
        memoId: memo1.id,
        authorId: faisal.id,
        body: "Three quotations received and comparable. Vendor B is lowest at BDT 18,40,000 and meets the technical specification. No procurement objection.",
        type: "APPROVAL",
        createdAt: daysAgo(2, 4),
      },
    ],
  });

  const quotation = Buffer.from(
    [
      "VENDOR QUOTATION COMPARISON — PHYSICS LABORATORY EQUIPMENT",
      "Reference: NSU/PROC/2026/PHY-108",
      "",
      "Item                                    Vendor A      Vendor B      Vendor C",
      "Digital storage oscilloscope x6       9,60,000      8,88,000      9,15,000",
      "Programmable DC power supply x4       4,40,000      4,12,000      4,30,000",
      "Function generator x6                 5,70,000      5,40,000      5,55,000",
      "-----------------------------------------------------------------------",
      "Total (incl. VAT)                    19,70,000     18,40,000     19,00,000",
      "Warranty                                2 years       3 years       2 years",
      "Delivery                              8 weeks       6 weeks       7 weeks",
      "",
      "Recommendation: Vendor B — lowest total cost, longest warranty, shortest lead time.",
    ].join("\n"),
    "utf8",
  );

  await prisma.attachment.create({
    data: {
      organizationId: nsu.id,
      memoId: memo1.id,
      filename: "vendor-quotation-comparison.txt",
      mimeType: "text/plain",
      size: quotation.byteLength,
      data: quotation,
      uploadedById: tanvir.id,
      createdAt: daysAgo(9, 1),
    },
  });

  // ---- 2. fully approved
  const memo2 = await createMemo({
    subject: "Annual leave request — 12 to 20 September 2026",
    body: `I request approval for annual leave from **12 September 2026** to **20 September 2026**, returning to duty on 21 September.

## Coverage arrangements

- PHY 108 sections 3 and 7 will be covered by Dr. Kamal Uddin, who has confirmed availability.
- Laboratory supervision passes to the senior teaching assistant for the period.
- No examinations or submission deadlines fall inside these dates.

This is against my accrued balance of 18 days.`,
    authorId: tanvir.id,
    department: "Academic Affairs",
    category: "HR",
    priority: "NORMAL",
    status: "APPROVED",
    createdAt: daysAgo(21),
    submittedAt: daysAgo(21),
    completedAt: daysAgo(18, 6),
    lastActivityAt: daysAgo(18, 6),
    finalApproverId: mehjabin.id,
    submissionCount: 1,
    steps: [
      {
        assigneeId: nusrat.id,
        label: "Line Manager",
        stepType: "APPROVAL",
        status: "APPROVED",
        comment: "Coverage arrangements are satisfactory. Approved.",
        actedAt: daysAgo(20, 2),
      },
      {
        assigneeId: mehjabin.id,
        label: "HR",
        stepType: "APPROVAL",
        status: "APPROVED",
        comment: "Balance verified at 18 days. Leave recorded against the FY2026 entitlement.",
        actedAt: daysAgo(18, 6),
      },
    ],
  });

  await prisma.comment.createMany({
    data: [
      {
        memoId: memo2.id,
        authorId: nusrat.id,
        body: "Coverage arrangements are satisfactory. Approved.",
        type: "APPROVAL",
        createdAt: daysAgo(20, 2),
      },
      {
        memoId: memo2.id,
        authorId: mehjabin.id,
        body: "Balance verified at 18 days. Leave recorded against the FY2026 entitlement.",
        type: "APPROVAL",
        createdAt: daysAgo(18, 6),
      },
    ],
  });

  // ---- 3. returned to the author for changes, now on version 2
  const memo3 = await createMemo({
    subject: "Revision of the internal expense reimbursement policy",
    body: `## Proposal

The current reimbursement ceiling of BDT 2,000 per day for domestic travel has not been revised since 2019. This memo proposes raising it to **BDT 3,500 per day**, with the following structure:

| Category | Current | Proposed |
| --- | --- | --- |
| Domestic travel, per day | 2,000 | 3,500 |
| Conference registration | 15,000 | 25,000 |

## Implementation

The revised ceilings would apply to claims submitted on or after 1 October 2026.

*Revised following the Finance Manager's comments: a per-category breakdown and the 2019 baseline have been added.*`,
    authorId: mehjabin.id,
    department: "Human Resources",
    category: "Administrative",
    priority: "HIGH",
    status: "CHANGES_REQUESTED",
    createdAt: daysAgo(14),
    submittedAt: daysAgo(14),
    lastActivityAt: daysAgo(4, 8),
    versionNumber: 2,
    submissionCount: 1,
    steps: [
      {
        assigneeId: imran.id,
        label: "Finance",
        stepType: "APPROVAL",
        status: "CHANGES_REQUESTED",
        comment:
          "The proposal does not show the budget impact. Please add the projected annual cost based on last year's claim volume, and separate the domestic and conference ceilings into their own lines.",
        actedAt: daysAgo(4, 8),
      },
      {
        assigneeId: sadia.id,
        label: "Director",
        stepType: "APPROVAL",
        status: "SKIPPED",
      },
    ],
  });

  await prisma.memoVersion.create({
    data: {
      memoId: memo3.id,
      versionNumber: 2,
      subject: "Revision of the internal expense reimbursement policy",
      body: "Revised draft with the per-category breakdown requested by Finance.",
      editedById: mehjabin.id,
      submissionNumber: 0,
      createdAt: daysAgo(3, 2),
    },
  });

  await prisma.comment.create({
    data: {
      memoId: memo3.id,
      authorId: imran.id,
      body: "The proposal does not show the budget impact. Please add the projected annual cost based on last year's claim volume, and separate the domestic and conference ceilings into their own lines.",
      type: "CHANGE_REQUEST",
      createdAt: daysAgo(4, 8),
    },
  });

  // ---- 4. rejected
  const memo4 = await createMemo({
    subject: "Request for additional server capacity in the campus data centre",
    body: `## Request

Provision of two additional rack-mounted servers to support the research computing cluster.

## Specification

- 2 x dual-socket servers, 512 GB RAM, 4 x NVMe 3.84 TB
- Estimated cost: **BDT 42,00,000**

## Rationale

Current cluster utilisation peaks at 94 per cent during the thesis submission window.`,
    authorId: tanvir.id,
    department: "Academic Affairs",
    category: "Technical",
    priority: "HIGH",
    status: "REJECTED",
    createdAt: daysAgo(30),
    submittedAt: daysAgo(30),
    completedAt: daysAgo(27, 4),
    lastActivityAt: daysAgo(27, 4),
    submissionCount: 1,
    steps: [
      {
        assigneeId: nusrat.id,
        label: "Department Head",
        stepType: "APPROVAL",
        status: "REJECTED",
        comment:
          "Rejected at this stage. The university has committed to the cloud migration completing in Q1 2027, and on-premise capital purchases of this size are on hold until that review concludes. Please resubmit as a cloud capacity request instead.",
        actedAt: daysAgo(27, 4),
      },
      {
        assigneeId: imran.id,
        label: "Finance",
        stepType: "APPROVAL",
        status: "SKIPPED",
      },
    ],
  });

  await prisma.comment.create({
    data: {
      memoId: memo4.id,
      authorId: nusrat.id,
      body: "Rejected at this stage. The university has committed to the cloud migration completing in Q1 2027, and on-premise capital purchases of this size are on hold until that review concludes. Please resubmit as a cloud capacity request instead.",
      type: "REJECTION",
      createdAt: daysAgo(27, 4),
    },
  });

  // ---- 5. an untouched draft
  await createMemo({
    subject: "Formation of the curriculum review committee for the 2027 syllabus",
    body: `## Purpose

To constitute a committee to review the undergraduate Physics syllabus ahead of the 2027 academic cycle.

## Proposed membership

- Chair: Head of Department
- Two senior faculty members
- One representative from Academic Affairs
- One student representative from the final year

## Draft terms of reference

*Still being written — do not submit yet.*`,
    authorId: tanvir.id,
    department: "Academic Affairs",
    category: "Academic",
    priority: "NORMAL",
    status: "DRAFT",
    createdAt: daysAgo(2),
    lastActivityAt: daysAgo(2),
  });

  // ---- 6. waiting on the administrator, so the admin login has an inbox item
  const memo6 = await createMemo({
    subject: "Office relocation plan for the Registrar's wing",
    body: `## Summary

The Registrar's wing on the third floor requires temporary relocation while the electrical rewiring in Block B is carried out.

## Proposed arrangement

1. Records and archives move to the ground-floor store room (secure, climate controlled).
2. Front-desk services relocate to the Admissions counter for the duration.
3. Estimated duration: **three weeks**, beginning the first week of October.

## Cost

Movement and temporary partitioning is estimated at **BDT 1,85,000**, absorbed within the facilities maintenance budget.`,
    authorId: faisal.id,
    department: "Procurement",
    category: "Administrative",
    priority: "NORMAL",
    status: "PENDING_APPROVAL",
    createdAt: daysAgo(3),
    submittedAt: daysAgo(3),
    lastActivityAt: daysAgo(3),
    currentPosition: 0,
    submissionCount: 1,
    steps: [
      {
        assigneeId: rashida.id,
        label: "Registrar",
        stepType: "APPROVAL",
        status: "ACTIVE",
      },
      {
        assigneeId: sadia.id,
        label: "Director",
        stepType: "APPROVAL",
        status: "PENDING",
      },
    ],
  });

  await prisma.organization.update({
    where: { id: nsu.id },
    data: { memoSequence: sequence },
  });

  // ---------------------------------------------------------- delegation
  await prisma.delegation.create({
    data: {
      organizationId: nsu.id,
      delegatorId: sadia.id,
      delegateId: rashida.id,
      startDate: daysAgo(2),
      endDate: new Date(now + 12 * 86_400_000),
      reason: "Overseas conference — Registrar to act on my approvals.",
      createdAt: daysAgo(2),
    },
  });

  // ------------------------------------------------------- notifications
  await prisma.notification.createMany({
    data: [
      {
        organizationId: nsu.id,
        userId: imran.id,
        type: "ACTION_REQUIRED",
        title: `${memo1.memoNumber} needs your action`,
        message: `"${memo1.subject}" reached you for approval.`,
        memoId: memo1.id,
        isRead: false,
        createdAt: daysAgo(2, 4),
      },
      {
        organizationId: nsu.id,
        userId: rashida.id,
        type: "ACTION_REQUIRED",
        title: `${memo6.memoNumber} needs your action`,
        message: `Faisal Alam submitted "${memo6.subject}" for your approval.`,
        memoId: memo6.id,
        isRead: false,
        createdAt: daysAgo(3),
      },
      {
        organizationId: nsu.id,
        userId: rashida.id,
        type: "WORKFLOW_ASSIGNED",
        title: "Sadia Rahman delegated their approvals to you",
        message:
          "You can act on Sadia Rahman's workflow steps until the delegation ends. Their pending items appear in your inbox.",
        isRead: false,
        createdAt: daysAgo(2),
      },
      {
        organizationId: nsu.id,
        userId: mehjabin.id,
        type: "CHANGES_REQUESTED",
        title: `Changes requested on ${memo3.memoNumber}`,
        message: `Imran Hossain asked for changes to "${memo3.subject}".`,
        memoId: memo3.id,
        isRead: false,
        createdAt: daysAgo(4, 8),
      },
      {
        organizationId: nsu.id,
        userId: tanvir.id,
        type: "WORKFLOW_COMPLETED",
        title: `${memo2.memoNumber} is fully approved`,
        message: `Mehjabin Chowdhury gave the final approval for "${memo2.subject}".`,
        memoId: memo2.id,
        isRead: true,
        createdAt: daysAgo(18, 6),
      },
      {
        organizationId: nsu.id,
        userId: tanvir.id,
        type: "MEMO_REJECTED",
        title: `${memo4.memoNumber} was rejected`,
        message: `Nusrat Jahan rejected "${memo4.subject}".`,
        memoId: memo4.id,
        isRead: true,
        createdAt: daysAgo(27, 4),
      },
      {
        organizationId: nsu.id,
        userId: tanvir.id,
        type: "COMMENT_ADDED",
        title: `New comment on ${memo1.memoNumber}`,
        message: `Imran Hossain commented on "${memo1.subject}".`,
        memoId: memo1.id,
        isRead: false,
        createdAt: daysAgo(2, 1),
      },
    ],
  });

  // ------------------------------------------------------------ audit log
  await prisma.auditLog.createMany({
    data: [
      {
        organizationId: nsu.id,
        userId: rashida.id,
        eventType: "ORGANIZATION_CREATED",
        entityType: "Organization",
        entityId: nsu.id,
        description: 'Organization "North South University" (NSU) registered',
        createdAt: daysAgo(120),
      },
      {
        organizationId: nsu.id,
        userId: tanvir.id,
        eventType: "MEMO_CREATED",
        entityType: "Memo",
        entityId: memo1.id,
        description: `Memo ${memo1.memoNumber} created: "${memo1.subject}"`,
        createdAt: daysAgo(9, 2),
      },
      {
        organizationId: nsu.id,
        userId: tanvir.id,
        eventType: "MEMO_SUBMITTED",
        entityType: "Memo",
        entityId: memo1.id,
        description: `${memo1.memoNumber} submitted into a 4-step workflow`,
        createdAt: daysAgo(9),
      },
      {
        organizationId: nsu.id,
        userId: nusrat.id,
        eventType: "WORKFLOW_APPROVED",
        entityType: "Memo",
        entityId: memo1.id,
        description: `Nusrat Jahan performed APPROVE on ${memo1.memoNumber}`,
        createdAt: daysAgo(7, 5),
      },
      {
        organizationId: nsu.id,
        userId: faisal.id,
        eventType: "WORKFLOW_REVIEWED",
        entityType: "Memo",
        entityId: memo1.id,
        description: `Faisal Alam performed COMPLETE_REVIEW on ${memo1.memoNumber}`,
        createdAt: daysAgo(2, 4),
      },
      {
        organizationId: nsu.id,
        userId: imran.id,
        eventType: "WORKFLOW_CHANGES_REQUESTED",
        entityType: "Memo",
        entityId: memo3.id,
        description: `Imran Hossain performed REQUEST_CHANGES on ${memo3.memoNumber}`,
        createdAt: daysAgo(4, 8),
      },
      {
        organizationId: nsu.id,
        userId: nusrat.id,
        eventType: "WORKFLOW_REJECTED",
        entityType: "Memo",
        entityId: memo4.id,
        description: `Nusrat Jahan performed REJECT on ${memo4.memoNumber}`,
        createdAt: daysAgo(27, 4),
      },
      {
        organizationId: nsu.id,
        userId: mehjabin.id,
        eventType: "WORKFLOW_COMPLETED",
        entityType: "Memo",
        entityId: memo2.id,
        description: `${memo2.memoNumber} completed with final approval`,
        createdAt: daysAgo(18, 6),
      },
      {
        organizationId: nsu.id,
        userId: sadia.id,
        eventType: "DELEGATION_CREATED",
        entityType: "Delegation",
        entityId: rashida.id,
        description: "Sadia Rahman delegated authority to Rashida Karim",
        createdAt: daysAgo(2),
      },
    ],
  });

  // ================================================================ tenant 2
  // A second, entirely separate organization. Nothing here is reachable from
  // an NSU account, which is what makes the isolation demonstration concrete.
  const acme = await prisma.organization.create({
    data: {
      name: "Acme Logistics Limited",
      slug: "ACME",
      contactEmail: "office@acme.demo",
      contactPhone: "+880 2 41010101",
      address: "Level 7, Corporate Tower, Gulshan 1, Dhaka 1212, Bangladesh",
      memoSequence: 1,
      createdAt: daysAgo(60),
    },
  });

  const acmeOps = await prisma.department.create({
    data: {
      organizationId: acme.id,
      name: "Operations",
      description: "Fleet, warehousing and dispatch",
      createdAt: daysAgo(60),
    },
  });

  const acmeFinance = await prisma.department.create({
    data: {
      organizationId: acme.id,
      name: "Finance",
      description: "Accounts and financial control",
      createdAt: daysAgo(60),
    },
  });

  const acmeCategory = await prisma.memoCategory.create({
    data: {
      organizationId: acme.id,
      name: "Financial",
      description: "Budget and expenditure matters",
      createdAt: daysAgo(60),
    },
  });

  const daniel = await prisma.user.create({
    data: {
      organizationId: acme.id,
      email: "admin@acme.demo",
      passwordHash,
      name: "Daniel Okafor",
      designation: "Managing Director",
      departmentId: acmeFinance.id,
      role: "ORG_ADMIN",
      lastLoginAt: daysAgo(1),
      createdAt: daysAgo(60),
    },
  });

  const priya = await prisma.user.create({
    data: {
      organizationId: acme.id,
      email: "priya@acme.demo",
      passwordHash,
      name: "Priya Nair",
      designation: "Operations Manager",
      departmentId: acmeOps.id,
      role: "USER",
      lastLoginAt: daysAgo(2),
      createdAt: daysAgo(58),
    },
  });

  const acmeMemo = await prisma.memo.create({
    data: {
      organizationId: acme.id,
      memoNumber: `ACME-${new Date().getFullYear()}-0001`,
      subject: "Q3 fleet maintenance budget allocation",
      body: `## Request

Approval of **BDT 12,50,000** for scheduled Q3 maintenance across the 40-vehicle delivery fleet.

This memo belongs to Acme Logistics. No account outside this organization can open it, find it in search, or download anything attached to it.`,
      authorId: priya.id,
      departmentId: acmeOps.id,
      categoryId: acmeCategory.id,
      priority: "HIGH",
      status: "PENDING_APPROVAL",
      currentPosition: 0,
      submissionCount: 1,
      createdAt: daysAgo(5),
      submittedAt: daysAgo(5),
      lastActivityAt: daysAgo(5),
      versions: {
        create: {
          versionNumber: 1,
          subject: "Q3 fleet maintenance budget allocation",
          body: "Approval of BDT 12,50,000 for scheduled Q3 maintenance.",
          editedById: priya.id,
          submissionNumber: 1,
          createdAt: daysAgo(5),
        },
      },
      workflowSteps: {
        create: {
          position: 0,
          assigneeId: daniel.id,
          label: "Managing Director",
          stepType: "APPROVAL",
          status: "ACTIVE",
          createdAt: daysAgo(5),
        },
      },
    },
  });

  await prisma.notification.create({
    data: {
      organizationId: acme.id,
      userId: daniel.id,
      type: "ACTION_REQUIRED",
      title: `${acmeMemo.memoNumber} needs your action`,
      message: `Priya Nair submitted "${acmeMemo.subject}" for your approval.`,
      memoId: acmeMemo.id,
      createdAt: daysAgo(5),
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: acme.id,
      userId: daniel.id,
      eventType: "ORGANIZATION_CREATED",
      entityType: "Organization",
      entityId: acme.id,
      description: 'Organization "Acme Logistics Limited" (ACME) registered',
      createdAt: daysAgo(60),
    },
  });

  console.log(`
Seed complete.

  North South University (NSU) — ${nsuUsers.length} users, ${sequence} memos
  Acme Logistics Limited (ACME) — 2 users, 1 memo

  Every demonstration account uses the password:  ${DEMO_PASSWORD}

  NSU
    admin@nsu.demo      Rashida Karim       Administrator, Registrar   (has an inbox item + a delegation)
    tanvir@nsu.demo     Tanvir Ahmed        Senior Lecturer            (author of most memos, has a draft)
    nusrat@nsu.demo     Nusrat Jahan        Head of Department
    imran@nsu.demo      Imran Hossain       Finance Manager            (memo waiting on him now)
    sadia@nsu.demo      Sadia Rahman        Director of Operations     (delegated to the Registrar)
    faisal@nsu.demo     Faisal Alam         Procurement Officer
    mehjabin@nsu.demo   Mehjabin Chowdhury  HR Manager                 (has a change request to address)

  ACME  (use this to demonstrate tenant isolation)
    admin@acme.demo     Daniel Okafor       Administrator
    priya@acme.demo     Priya Nair          Operations Manager
`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
