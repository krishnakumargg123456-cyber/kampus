import AsyncStorage from '@react-native-async-storage/async-storage';
import API_BASE_URL from '../config/api';

const CAREER_CACHE_KEY = 'kampus_career_bootstrap_cache_v1';
import type {
  CareerOpportunity,
  JobApplication,
  ResumeDocument,
  CareerRoadmap,
} from '../../../src/types/career';

function getHeaders(token?: string | null, userId?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (userId) {
    headers['x-user-id'] = userId;
  }
  return headers;
}

export interface CareerBootstrapResponse {
  opportunities: CareerOpportunity[];
  applications: JobApplication[];
  savedOpportunityIds: string[];
  resumes: ResumeDocument[];
  roadmap: CareerRoadmap;
  role: string;
}

const FALLBACK_CAREER: CareerBootstrapResponse = {
  opportunities: [
    {
      id: 'opp_swe_intern_flagship',
      title: 'Software Engineering Student Intern',
      organizationId: 'org_civic_design',
      organizationName: 'CivicTech & Public Systems Studio',
      organizationVerified: true,
      location: 'Bengaluru / Hybrid',
      workFormat: 'Hybrid',
      opportunityType: 'Internship',
      category: 'Software Development',
      experienceLevel: 'Fresher / Student',
      educationRequirement: 'Enrolled B.Tech / B.E. / MCA / B.Sc CS student',
      requiredSkills: ['TypeScript', 'React', 'SQL', 'Git'],
      preferredSkills: ['Node.js', 'Automated Testing', 'Accessibility'],
      isPaid: true,
      compensationLabel: '₹25,000 - ₹40,000 / month · Stipend + Certificate',
      deadlineISO: '2026-12-25',
      publishedAtISO: '2026-11-20',
      listingSource: 'KAMPUS Authorized Recruiter',
      applicationMode: 'KAMPUS-Hosted',
      aboutOrganization: 'Technology studio deploying civic software infrastructure and digital public platforms.',
      roleDescription: 'Build modern responsive interfaces, REST backend services, and assist with production deployments.',
      responsibilities: [
        'Build features in React and TypeScript with component test coverage.',
        'Collaborate on REST API contracts and relational database models.',
      ],
      qualifications: ['Active student enrollment with strong programming fundamentals.'],
      benefits: ['Stipend + Completion Certificate', 'Direct PPO consideration for top performers'],
      applicationProcess: ['Submit through KAMPUS Portal with verified student profile.'],
      importantDates: ['Rolling application review window.'],
      status: 'Open',
      createdById: 'system',
    },
    {
      id: 'opp_research_fellow_flagship',
      title: 'Undergraduate Summer Research Assistantship',
      organizationId: 'org_nptel_research',
      organizationName: 'National Academic Research Fellowship',
      organizationVerified: true,
      location: 'IIT / IISc / University Labs',
      workFormat: 'Onsite',
      opportunityType: 'Research Opportunity',
      category: 'Research',
      experienceLevel: 'Research Track',
      educationRequirement: '2nd / 3rd year B.Tech / B.Sc / M.Sc scholars',
      requiredSkills: ['Python', 'Academic Writing', 'Literature Review'],
      preferredSkills: ['Data Analysis', 'LaTeX'],
      isPaid: true,
      compensationLabel: '₹30,000 - ₹45,000 / month · Research Fellowship',
      deadlineISO: '2026-12-28',
      publishedAtISO: '2026-11-21',
      listingSource: 'Official External Portal',
      applicationMode: 'KAMPUS-Hosted',
      aboutOrganization: 'Faculty-mentored collegiate research initiatives across Computer Science and Engineering.',
      roleDescription: 'Work alongside research scholars on dataset synthesis, experimental runs, and technical reports.',
      responsibilities: ['Run experiments and log reproducibility parameters.', 'Draft literature review sections.'],
      qualifications: ['Strong academic standing (CGPA > 7.0 preferred).'],
      benefits: ['Monthly research fellowship', 'Co-authorship on peer-reviewed papers'],
      applicationProcess: ['Submit application via KAMPUS Portal.'],
      importantDates: ['Applications close end of month.'],
      status: 'Open',
      createdById: 'system',
    },
    {
      id: 'opp_campus_analyst_flagship',
      title: 'Associate Data & Product Analyst',
      organizationId: 'org_kampus_cell',
      organizationName: 'Campus Placement & Career Cell',
      organizationVerified: true,
      location: 'Mumbai / Pune / Hybrid',
      workFormat: 'Hybrid',
      opportunityType: 'Campus Placement',
      category: 'Data Science',
      experienceLevel: '0-1 Years',
      educationRequirement: 'Final-year undergraduate / postgraduate candidates',
      requiredSkills: ['SQL', 'Python', 'Statistics', 'Excel'],
      preferredSkills: ['PowerBI', 'Product Analytics'],
      isPaid: true,
      compensationLabel: '8.5 - 12.0 LPA · Full-Time Graduate Role',
      deadlineISO: '2026-12-30',
      publishedAtISO: '2026-11-22',
      listingSource: 'KAMPUS Authorized Recruiter',
      applicationMode: 'KAMPUS-Hosted',
      aboutOrganization: 'Annual corporate campus recruitment drive for technical analysts.',
      roleDescription: 'Analyze business funnels, cohort behavior, and build automated reporting pipelines.',
      responsibilities: ['Write analytical SQL queries.', 'Design dashboards for executive decision making.'],
      qualifications: ['B.Tech / B.E. / B.Sc / BCA graduating cohort.'],
      benefits: ['Full-time corporate role with health insurance and signing bonus.'],
      applicationProcess: ['Apply through KAMPUS Placement Cell.'],
      importantDates: ['Placement aptitude round on Dec 30.'],
      status: 'Open',
      createdById: 'system',
    },
  ],
  applications: [],
  savedOpportunityIds: [],
  resumes: [
    {
      id: 'res_default',
      versionName: 'General Technical Resume (ATS Standard)',
      summary: 'Passionate student technologist focused on software engineering, problem solving, and modern campus platforms.',
      skills: ['TypeScript', 'Python', 'SQL', 'React', 'Problem Solving'],
      isDefault: true,
      updatedAt: new Date().toISOString(),
      createdById: 'system',
    } as any,
  ],
  roadmap: {
    targetDomain: 'Full-Stack Software Engineering',
    completedTopics: ['Data Structures & Algorithms', 'Database Systems', 'Object Oriented Programming'],
  } as any,
  role: 'Student',
};

export const careerApi = {
  async getBootstrap(token?: string | null, userId?: string | null): Promise<CareerBootstrapResponse & { isOfflineCache?: boolean }> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const res = await fetch(`${API_BASE_URL}/api/career/bootstrap`, {
        method: 'POST',
        headers: getHeaders(token, userId),
        body: JSON.stringify({ userId }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        throw new Error(`Career server returned HTTP ${res.status}`);
      }
      const data = await res.json();
      const payload: CareerBootstrapResponse = {
        opportunities: Array.isArray(data?.opportunities) ? data.opportunities : [],
        applications: Array.isArray(data?.applications) ? data.applications : [],
        savedOpportunityIds: Array.isArray(data?.savedOpportunityIds) ? data.savedOpportunityIds : [],
        resumes: Array.isArray(data?.resumes) ? data.resumes : [],
        roadmap: data?.roadmap || FALLBACK_CAREER.roadmap,
        role: data?.role || 'Student',
      };
      await AsyncStorage.setItem(CAREER_CACHE_KEY, JSON.stringify(payload)).catch(() => {});
      return payload;
    } catch (err) {
      try {
        const cached = await AsyncStorage.getItem(CAREER_CACHE_KEY);
        if (cached) {
          return { ...JSON.parse(cached), isOfflineCache: true };
        }
      } catch {}
      throw err instanceof Error ? err : new Error('Unable to load Career data.');
    }
  },

  async applyToOpportunity(
    opportunityId: string,
    roleTitle: string,
    companyName: string,
    personalNotes: string = '',
    token?: string | null,
    userId?: string | null
  ): Promise<JobApplication> {
    const res = await fetch(`${API_BASE_URL}/api/career/applications`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({
        userId,
        opportunityId,
        roleTitle,
        companyName,
        personalNotes,
        consentConfirmed: true,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.application) {
      throw new Error(data.message || 'Failed to submit application.');
    }
    return data.application;
  },

  async toggleSavedOpportunity(
    opportunityId: string,
    token?: string | null,
    userId?: string | null
  ): Promise<string[]> {
    const res = await fetch(`${API_BASE_URL}/api/career/saved`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId, opportunityId }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Failed to update saved opportunity.');
    }
    return data.savedOpportunityIds || [];
  },

  async createResume(
    title: string,
    summary: string,
    skills: string[],
    token?: string | null,
    userId?: string | null
  ): Promise<ResumeDocument> {
    const res = await fetch(`${API_BASE_URL}/api/career/resumes`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({
        userId,
        versionName: title,
        title,
        summary,
        skills,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.resume) {
      throw new Error(data.message || 'Failed to create resume.');
    }
    return data.resume;
  },

  async deleteResume(
    resumeId: string,
    token?: string | null,
    userId?: string | null
  ): Promise<boolean> {
    const uid = userId ? `?userId=${encodeURIComponent(userId)}` : '';
    const res = await fetch(`${API_BASE_URL}/api/career/resumes/${encodeURIComponent(resumeId)}${uid}`, {
      method: 'DELETE',
      headers: getHeaders(token, userId),
    });
    if (!res.ok) {
      throw new Error('Failed to delete resume.');
    }
    return true;
  },
};
