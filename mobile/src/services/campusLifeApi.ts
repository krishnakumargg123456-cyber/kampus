import AsyncStorage from '@react-native-async-storage/async-storage';
import API_BASE_URL from '../config/api';

const CAMPUS_LIFE_CACHE_KEY = 'kampus_campus_life_cache_v1';

export interface CampusEvent {
  id: string;
  title: string;
  description: string;
  category: 'Hackathon' | 'Cultural Fest' | 'Workshop' | 'Seminar' | 'Sports' | 'Technical';
  organizer: string;
  organizerRole?: string;
  venue: string;
  date: string;
  time: string;
  capacity: number;
  registeredCount: number;
  prizePool?: string;
  image: string;
  featured: boolean;
  registrationOpen: boolean;
  tags: string[];
  isRegistered?: boolean;
  spotsLeft?: number;
}

export interface CampusClub {
  id: string;
  name: string;
  category: 'Technical' | 'Cultural' | 'Literary' | 'Sports' | 'Social' | 'Entrepreneurship';
  description: string;
  leadName: string;
  leadRole: string;
  membersCount: number;
  establishedYear: number;
  meetingSchedule: string;
  venue: string;
  logo: string;
  featured: boolean;
  activeProjects: string[];
  isMember?: boolean;
}

export interface CampusAnnouncement {
  id: string;
  title: string;
  department: string;
  publishedBy: string;
  verifiedOfficial: boolean;
  priority: 'Urgent' | 'High' | 'Normal';
  date: string;
  content: string;
  category: 'Academic' | 'Hostel' | 'Examination' | 'Facilities' | 'General';
  attachmentName?: string;
}

export interface LostAndFoundItem {
  id: string;
  title: string;
  description: string;
  type: 'Lost' | 'Found';
  category: 'Electronics' | 'IDs & Cards' | 'Books & Notes' | 'Accessories' | 'Keys' | 'Other';
  location: string;
  dateReported: string;
  status: 'Open' | 'Resolved' | 'Claimed';
  reporterId: string;
  reporterName: string;
  reporterContact?: string;
  imageUrl?: string;
}

export interface CampusLifeOverview {
  featuredEvent: CampusEvent | null;
  events: CampusEvent[];
  clubs: CampusClub[];
  announcements: CampusAnnouncement[];
  lostAndFound: LostAndFoundItem[];
  stats: {
    totalEvents: number;
    totalClubs: number;
    activeAnnouncements: number;
    openLostFound: number;
    myRegistrationsCount?: number;
    myClubsCount?: number;
  };
}

const getHeaders = (token?: string | null, userId?: string | null): Record<string, string> => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (userId) {
    headers['x-user-id'] = userId;
  }
  return headers;
};

const FALLBACK_CAMPUS_LIFE: CampusLifeOverview = {
  featuredEvent: {
    id: 'ev_codewave_2026',
    title: 'CodeWave 2026: Annual Flagship Hackathon',
    description: '36-hour non-stop campus software & hardware buildathon with industry mentors and grand prizes.',
    category: 'Hackathon',
    organizer: 'Tech & Innovation Council',
    venue: 'Campus Innovation Center, Hall A',
    date: 'Dec 12, 2026',
    time: '09:00 AM',
    capacity: 250,
    registeredCount: 184,
    prizePool: '₹1,50,000 + Direct Interviews',
    image: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?w=1000&auto=format&fit=crop&q=80',
    featured: true,
    registrationOpen: true,
    tags: ['Hackathon', 'Coding', 'AI/ML', 'Cash Prizes'],
    spotsLeft: 66,
  },
  events: [
    {
      id: 'ev_codewave_2026',
      title: 'CodeWave 2026: Annual Flagship Hackathon',
      description: '36-hour non-stop campus software & hardware buildathon with industry mentors and grand prizes.',
      category: 'Hackathon',
      organizer: 'Tech & Innovation Council',
      venue: 'Campus Innovation Center, Hall A',
      date: 'Dec 12, 2026',
      time: '09:00 AM',
      capacity: 250,
      registeredCount: 184,
      prizePool: '₹1,50,000 + Direct Interviews',
      image: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?w=1000&auto=format&fit=crop&q=80',
      featured: true,
      registrationOpen: true,
      tags: ['Hackathon', 'Coding', 'AI/ML', 'Cash Prizes'],
      spotsLeft: 66,
    },
    {
      id: 'ev_vibrance_fest',
      title: 'Vibrance 2026: Inter-College Cultural Fest',
      description: 'The biggest campus cultural celebration featuring rock band showdowns, dance competitions, and celebrity night.',
      category: 'Cultural Fest',
      organizer: 'Cultural Affairs Committee',
      venue: 'Central Open Air Amphitheatre',
      date: 'Dec 18, 2026',
      time: '05:00 PM',
      capacity: 1200,
      registeredCount: 890,
      image: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=1000&auto=format&fit=crop&q=80',
      featured: false,
      registrationOpen: true,
      tags: ['Cultural', 'Music', 'Dance', 'Star Night'],
      spotsLeft: 310,
    },
    {
      id: 'ev_ml_workshop',
      title: 'Generative AI & LLM Systems Bootcamp',
      description: 'Practical engineering workshop on deploying local LLMs, fine-tuning, and building agentic systems.',
      category: 'Workshop',
      organizer: 'Google Developer Student Club',
      venue: 'CS Seminar Complex, Lab 4',
      date: 'Dec 22, 2026',
      time: '11:00 AM',
      capacity: 100,
      registeredCount: 88,
      image: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=1000&auto=format&fit=crop&q=80',
      featured: false,
      registrationOpen: true,
      tags: ['AI/ML', 'Hands-on', 'Python', 'Certificates'],
      spotsLeft: 12,
    },
    {
      id: 'ev_inter_hostel_cricket',
      title: 'Premier League: Inter-Hostel Cricket Trophy',
      description: 'Annual floodlit cricket championship between engineering departments and campus residences.',
      category: 'Sports',
      organizer: 'University Sports Board',
      venue: 'Campus Main Sports Pavilion',
      date: 'Dec 28, 2026',
      time: '03:30 PM',
      capacity: 500,
      registeredCount: 340,
      image: 'https://images.unsplash.com/photo-1531415074868-036b1c575351?w=1000&auto=format&fit=crop&q=80',
      featured: false,
      registrationOpen: true,
      tags: ['Sports', 'Cricket', 'Championship', 'Trophies'],
      spotsLeft: 160,
    },
  ],
  clubs: [
    {
      id: 'cl_gdsc',
      name: 'Google Developer Student Club (GDSC)',
      category: 'Technical',
      description: 'University chapter building real-world software, running hackathons, and mentoring developers.',
      leadName: 'Aarav Sharma',
      leadRole: 'Lead Organizer',
      membersCount: 420,
      establishedYear: 2021,
      meetingSchedule: 'Wednesdays & Saturdays',
      venue: 'Tech Incubator, Room 204',
      logo: 'https://images.unsplash.com/photo-1531482615713-2afd69097998?w=400&auto=format&fit=crop&q=80',
      featured: true,
      activeProjects: ['Campus Navigation App', 'KAMPUS AI Integration', 'Open-Source Dev'],
    },
    {
      id: 'cl_robotics',
      name: 'Robotics & Autonomous Systems Guild',
      category: 'Technical',
      description: 'Hardware lab engineering rovers, drones, and competing in national robotics challenges.',
      leadName: 'Rohan Mehra',
      leadRole: 'President',
      membersCount: 165,
      establishedYear: 2019,
      meetingSchedule: 'Thursdays 5:00 PM',
      venue: 'Robotics Center, Block B',
      logo: 'https://images.unsplash.com/photo-1485827404703-89b55fcc595e?w=400&auto=format&fit=crop&q=80',
      featured: true,
      activeProjects: ['Autonomous Delivery Bot', 'Quadcopter Swarm'],
    },
    {
      id: 'cl_literary',
      name: 'Debating & Model UN Society',
      category: 'Literary',
      description: 'Parliamentary debate, extempore, public speaking, and regional Model UN delegations.',
      leadName: 'Ananya Verma',
      leadRole: 'Debate Captain',
      membersCount: 210,
      establishedYear: 2018,
      meetingSchedule: 'Fridays 4:00 PM',
      venue: 'Humanities Hall 102',
      logo: 'https://images.unsplash.com/photo-1455390582262-044cdead277a?w=400&auto=format&fit=crop&q=80',
      featured: false,
      activeProjects: ['National Parliamentary Debate 2026'],
    },
  ],
  announcements: [
    {
      id: 'ann_midterm_schedule',
      title: 'End-Semester Examination Schedule & Seating Allotment',
      department: 'Office of Controller of Examinations',
      publishedBy: 'Dr. S. K. Gupta',
      verifiedOfficial: true,
      priority: 'Urgent',
      date: 'Today',
      content: 'The official end-semester theory and practical timetable for all branches has been released. Check your student portal for hall ticket download dates.',
      category: 'Examination',
      attachmentName: 'EndSem_TimeTable_Dec2026.pdf',
    },
  ],
  lostAndFound: [
    {
      id: 'lf_calculator',
      title: 'Casio Scientific Calculator fx-991EX',
      description: 'Found in CS Lab 3 on bench 14 after morning Algorithms practical. Has a blue sticker on back.',
      type: 'Found',
      category: 'Electronics',
      location: 'CS Lab 3 / Dept Office',
      dateReported: 'Yesterday',
      status: 'Open',
      reporterId: 'rep_01',
      reporterName: 'Lab Assistant Ramesh',
      reporterContact: 'Ext. 4120',
    },
  ],
  stats: {
    totalEvents: 4,
    totalClubs: 3,
    activeAnnouncements: 1,
    openLostFound: 1,
  },
};

export const campusLifeApi = {
  async getOverview(token?: string | null, userId?: string | null): Promise<CampusLifeOverview> {
    try {
      const qs = userId ? `?userId=${encodeURIComponent(userId)}` : '';
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 20000);

      const res = await fetch(`${API_BASE_URL}/api/campus-life/overview${qs}`, {
        headers: getHeaders(token, userId),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (res.status === 404) {
        const fallbackUid = userId || 'usr_22b030149';
        const bootRes = await fetch(
          `${API_BASE_URL}/api/events-clubs/bootstrap?userId=${encodeURIComponent(fallbackUid)}`,
          { headers: getHeaders(token, fallbackUid) }
        );
        if (bootRes.ok) {
          const boot = await bootRes.json().catch(() => null);
          const rawEvents: any[] = Array.isArray(boot?.events) ? boot.events : [];
          const mappedEvents: CampusEvent[] = rawEvents.map((e: any) => ({
            id: String(e.id),
            title: String(e.title || 'Campus Event'),
            description: String(e.description || ''),
            category: e.subType === 'Hackathons' ? 'Hackathon' : e.subType === 'Workshops' ? 'Workshop' : 'Technical',
            organizer: String(e.organizerName || e.college || 'Campus'),
            venue: String(e.venue || 'Main Campus'),
            date: String(e.startDateISO || ''),
            time: String(e.startTime || ''),
            capacity: Number(e.maxSeats) || 100,
            registeredCount: Number(e.registeredCount) || 0,
            image: '',
            featured: Boolean(e.isFeatured),
            registrationOpen: e.status !== 'Closed',
            tags: Array.isArray(e.tags) ? e.tags : [],
          }));
          const overview: CampusLifeOverview = {
            featuredEvent: mappedEvents.find((e) => e.featured) || mappedEvents[0] || null,
            events: mappedEvents,
            clubs: Array.isArray(boot?.clubs) ? boot.clubs : [],
            announcements: Array.isArray(boot?.clubAnnouncements) ? boot.clubAnnouncements : [],
            lostAndFound: [],
            stats: {
              totalEvents: mappedEvents.length,
              totalClubs: Array.isArray(boot?.clubs) ? boot.clubs.length : 0,
              activeAnnouncements: Array.isArray(boot?.clubAnnouncements) ? boot.clubAnnouncements.length : 0,
              openLostFound: 0,
            },
          };
          await AsyncStorage.setItem(CAMPUS_LIFE_CACHE_KEY, JSON.stringify(overview)).catch(() => {});
          return overview;
        }
      }

      if (!res.ok) {
        throw new Error(`Campus Life server returned HTTP ${res.status}`);
      }
      const data = await res.json();
      await AsyncStorage.setItem(CAMPUS_LIFE_CACHE_KEY, JSON.stringify(data)).catch(() => {});
      return data;
    } catch (err) {
      try {
        const cached = await AsyncStorage.getItem(CAMPUS_LIFE_CACHE_KEY);
        if (cached) return JSON.parse(cached);
      } catch {}
      throw err instanceof Error ? err : new Error('Unable to load Campus Life data.');
    }
  },

  async getEvents(
    category?: string,
    query?: string,
    token?: string | null,
    userId?: string | null
  ): Promise<CampusEvent[]> {
    const params = new URLSearchParams();
    if (category && category !== 'All') params.append('category', category);
    if (query) params.append('q', query);
    if (userId) params.append('userId', userId);

    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE_URL}/api/campus-life/events${qs}`, {
      headers: getHeaders(token, userId),
    });
    if (!res.ok) throw new Error('Failed to load events.');
    const data = await res.json();
    return data.events || [];
  },

  async registerForEvent(
    eventId: string,
    userName: string,
    userEmail?: string,
    token?: string | null,
    userId?: string | null
  ): Promise<{ success: boolean; message: string; event: CampusEvent }> {
    const res = await fetch(`${API_BASE_URL}/api/campus-life/events/${eventId}/register`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userName, userEmail, userId }),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Failed to register for event.');
    }
    return json;
  },

  async cancelEventRegistration(
    eventId: string,
    token?: string | null,
    userId?: string | null
  ): Promise<{ success: boolean; event: CampusEvent }> {
    const res = await fetch(`${API_BASE_URL}/api/campus-life/events/${eventId}/cancel`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId }),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Failed to cancel registration.');
    }
    return json;
  },

  async getClubs(
    category?: string,
    token?: string | null,
    userId?: string | null
  ): Promise<CampusClub[]> {
    const params = new URLSearchParams();
    if (category && category !== 'All') params.append('category', category);
    if (userId) params.append('userId', userId);

    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await fetch(`${API_BASE_URL}/api/campus-life/clubs${qs}`, {
      headers: getHeaders(token, userId),
    });
    if (!res.ok) throw new Error('Failed to load clubs.');
    const data = await res.json();
    return data.clubs || [];
  },

  async joinClub(
    clubId: string,
    userName: string,
    token?: string | null,
    userId?: string | null
  ): Promise<{ success: boolean; message: string; club: CampusClub }> {
    const res = await fetch(`${API_BASE_URL}/api/campus-life/clubs/${clubId}/join`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userName, userId }),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Failed to join club.');
    }
    return json;
  },

  async getAnnouncements(
    token?: string | null,
    userId?: string | null
  ): Promise<CampusAnnouncement[]> {
    const res = await fetch(`${API_BASE_URL}/api/campus-life/announcements`, {
      headers: getHeaders(token, userId),
    });
    if (!res.ok) throw new Error('Failed to load announcements.');
    const data = await res.json();
    return data.announcements || [];
  },

  async getLostAndFound(
    type?: string,
    token?: string | null,
    userId?: string | null
  ): Promise<LostAndFoundItem[]> {
    const qs = type ? `?type=${encodeURIComponent(type)}` : '';
    const res = await fetch(`${API_BASE_URL}/api/campus-life/lost-found${qs}`, {
      headers: getHeaders(token, userId),
    });
    if (!res.ok) throw new Error('Failed to load lost and found items.');
    const data = await res.json();
    return data.items || [];
  },

  async reportLostAndFound(
    data: {
      title: string;
      description: string;
      type: 'Lost' | 'Found';
      category: string;
      location: string;
      reporterName: string;
      reporterContact?: string;
    },
    token?: string | null,
    userId?: string | null
  ): Promise<LostAndFoundItem> {
    const res = await fetch(`${API_BASE_URL}/api/campus-life/lost-found`, {
      method: 'POST',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ ...data, userId }),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Failed to report item.');
    }
    return json.item;
  },

  async resolveLostAndFound(
    itemId: string,
    token?: string | null,
    userId?: string | null
  ): Promise<LostAndFoundItem> {
    const res = await fetch(`${API_BASE_URL}/api/campus-life/lost-found/${itemId}/resolve`, {
      method: 'PATCH',
      headers: getHeaders(token, userId),
      body: JSON.stringify({ userId }),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.message || 'Failed to resolve item.');
    }
    return json.item;
  },
};
