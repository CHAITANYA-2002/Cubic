import type { Campaign, Candidate, Opening, Person } from "../../shared/company";
import { defineTable } from "../db/table";

const stamps = [
  ["createdAt", "created_at", "text"],
  ["updatedAt", "updated_at", "text"],
] as const;

export const openings = defineTable<Opening>("openings", [
  ["id", "id", "int"],
  ["title", "title", "text"],
  ["team", "team", "text"],
  ["type", "type", "text"],
  ["mode", "mode", "text"],
  ["location", "location", "text"],
  ["status", "status", "text"],
  ["salaryMinInr", "salary_min_inr", "int"],
  ["salaryMaxInr", "salary_max_inr", "int"],
  ["headcount", "headcount", "int"],
  ["description", "description", "text"],
  ["hiringManager", "hiring_manager", "ref"],
  ...stamps,
]);

export const candidates = defineTable<Candidate>("candidates", [
  ["id", "id", "int"],
  ["openingId", "opening_id", "ref"],
  ["name", "name", "text"],
  ["email", "email", "text"],
  ["phone", "phone", "text"],
  ["source", "source", "text"],
  ["stage", "stage", "text"],
  ["rating", "rating", "int"],
  ["resumeUrl", "resume_url", "text"],
  ["linkedinUrl", "linkedin_url", "text"],
  ["expectedSalaryInr", "expected_salary_inr", "int"],
  ["noticeDays", "notice_days", "int"],
  ["nextStep", "next_step", "text"],
  ["nextStepDate", "next_step_date", "text"],
  ["rejectReason", "reject_reason", "text"],
  ["notes", "notes", "text"],
  ...stamps,
]);

export const people = defineTable<Person>("people", [
  ["id", "id", "int"],
  ["name", "name", "text"],
  ["title", "title", "text"],
  ["department", "department", "text"],
  ["type", "type", "text"],
  ["status", "status", "text"],
  ["email", "email", "text"],
  ["phone", "phone", "text"],
  ["location", "location", "text"],
  ["startDate", "start_date", "text"],
  ["endDate", "end_date", "text"],
  ["monthlyPayInr", "monthly_pay_inr", "int"],
  ["managerId", "manager_id", "ref"],
  ["userId", "user_id", "ref"],
  ["candidateId", "candidate_id", "ref"],
  ["onboarding", "onboarding", "json"],
  ["offboarding", "offboarding", "json"],
  ["exitType", "exit_type", "text"],
  ["exitReason", "exit_reason", "text"],
  ["notes", "notes", "text"],
  ...stamps,
]);

export const campaigns = defineTable<Campaign>("campaigns", [
  ["id", "id", "int"],
  ["name", "name", "text"],
  ["channel", "channel", "text"],
  ["site", "site", "text"],
  ["status", "status", "text"],
  ["goal", "goal", "text"],
  ["audience", "audience", "text"],
  ["utmCampaign", "utm_campaign", "text"],
  ["startDate", "start_date", "text"],
  ["endDate", "end_date", "text"],
  ["budgetInr", "budget_inr", "int"],
  ["spentInr", "spent_inr", "int"],
  ["reach", "reach", "int"],
  ["clicks", "clicks", "int"],
  ["ownerId", "owner_id", "ref"],
  ["notes", "notes", "text"],
  ...stamps,
]);
