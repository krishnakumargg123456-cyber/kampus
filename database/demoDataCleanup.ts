const seededRecordIds: Record<string, Set<string>> = {
  super_admin: new Set([
    'ad-campus-techfest',
    'adm-super-1',
    'adm-content-1',
    'adm-mod-1',
    'adm-support-1',
    'med-hero-1',
    'med-ai-1',
    'med-campus-1',
    'med-career-1',
    'med-brand-1',
    'res-1',
    'res-2',
    'res-3',
    'crs-1',
    'crs-2',
    'crs-3',
    'subj-1',
    'subj-2',
    'subj-3',
    'subj-4',
    'subj-5',
    'wver-init',
    'hver-init',
    'aud-init',
  ]),
  community: new Set([
    'post_dsa_recursion',
    'post_hackathon_win',
    'comm_tech_coding',
    'comm_gate_prep',
    'comm_campus_life',
  ]),
  campus_pulse: new Set([
    'poll_lib_quiet',
    'poll_shuttle_loop',
    'alt_admit_card',
    'alt_cs304_reschedule',
    'alt_water_hostel',
    'alt_scholarship_info',
    'dl_cs304_assign',
    'dl_elective_drop',
    'dl_midsem_start',
    'dl_ee_colloquium',
    'dl_project_proposal_tentative',
    'dl_holiday',
    'lf_calc_01',
    'lf_id_02',
    'fac_library',
    'fac_hostel',
    'fac_transport',
    'fac_cafeteria',
    'fac_labs',
    'fac_other',
    'dept_acad',
    'dept_cse',
    'dept_ee',
    'dept_services',
    'dept_dtu_cse',
    'inst_iitb',
    'inst_dtu',
    'sub_seed_1',
    'ann_midsem_schedule',
    'ann_course_drop',
    'ann_cse_cs304_reschedule',
    'ann_library_extended_hours',
    'ann_robotics_solar_grant',
    'ann_cse_restricted_ssh',
    'ann_archived_convocation',
    'ann_student_book_swap',
    'ann_dtu_exam',
  ]),
  career: new Set([
    'opp_swe_intern_sample',
    'opp_gsoc_external',
    'opp_research_fellow',
    'opp_campus_analyst',
    'opp_uiux_freelance',
    'sch_nsp_portal',
    'sch_ias_srpf',
    'sch_campus_prep_workshop',
    'org_kampus_cell',
    'org_opensource_gsoc',
    'org_nptel_research',
    'org_civic_design',
  ]),
  chat: new Set([
    'msg_demo_1',
    'msg_demo_2',
    'msg_demo_3',
    'msg_demo_4',
    'msg_demo_5',
    'msg_demo_6',
    'msg_demo_7',
    'msg_seed_22B030149_1',
    'msg_seed_22B030149_2',
    'req_seed_22B030149_kabir',
    'req_demo_kabir',
    'stu_aditya',
    'stu_ananya',
    'stu_rohan',
    'stu_meera',
    'stu_kabir',
    'conv_dm_22B030149_aditya',
    'conv_cs302_group',
    'conv_aditya_dm',
    'conv_exam_sprint',
  ]),
  events_clubs: new Set([
    'club_wncc',
    'club_robotics',
    'club_cultural',
    'club_ecell',
    'evt_hackkampus',
    'evt_applied_ai_workshop',
    'evt_unplugged_fest',
    'evt_career_resume',
    'mem_seed_1',
    'mem_seed_2',
    'mem_seed_3',
    'cact_1',
    'cact_2',
    'cact_3',
    'cann_1',
  ]),
  market: new Set([
    'mkt_demo_ncert_bio',
    'mkt_demo_sci_calc',
    'mkt_demo_study_lamp',
    'mkt_demo_drawing_kit',
    'mkt_demo_backpack',
    'mkt_demo_study_table',
    'mkt_demo_ref_books_bundle',
    'mkt_demo_headphones',
    'mkt_demo_lab_kit',
    'mkt_demo_sports_set',
  ]),
  rewards: new Set([
    'rw_study_planner_pack',
    'rw_career_ats_kit',
    'rw_campus_workshop_pass',
    'rw_digital_navy_crest',
    'chl_daily_voice',
    'chl_daily_locker',
    'chl_weekly_career',
    'chl_weekly_campus',
    'ach_first_study',
    'ach_quiz_master',
    'ach_resume_ready',
    'ach_event_explorer',
    'ach_club_participant',
    'ach_community_voice',
    'ach_doc_organizer',
    'ach_challenge_done',
  ]),
  studyhub: new Set([
    'note-algo-master',
    'pyq-algo-2025',
    'subj-cs302',
    'subj-cs401',
    'mat-cs302-dnc-notes',
    'mat-cs401-raft-guide',
    'qb-1',
    'qb-2',
    'rem-1',
  ]),
  study_partner: new Set([
    'goal-1',
    'peer-aditya',
    'peer-rohan',
    'grp-cs302',
    'req-partner-1',
    'sess-1',
  ]),
  skillswap: new Set([
    'lst_uiux_ananya',
    'lst_python_rohan',
    'lst_speaking_meera',
    'lst_web_kabir',
    'lst_math_tara',
    'lst_req_ananya_py',
  ]),
  campus_life: new Set([
    'cl_robotics',
    'cl_literary',
    'cl_music_band',
    'cl_e_cell',
    'ev_codewave_2026',
    'ev_mood_indigo_prelims',
    'ev_ml_deep_dive',
    'ev_inter_hostel_cricket',
    'mem_demo_1',
    'lf_casio_calc',
    'lf_boat_airpodes',
    'lf_room_keys',
    'ann_end_sem_schedule',
    'ann_hostel_wifi',
    'ann_scholarships',
    'reg_demo_1',
  ]),
  college_explorer: new Set([
    'exam_jee_main',
    'exam_jee_adv',
    'exam_neet_ug',
    'exam_cuet_ug',
    'exam_cat',
    'exam_clat',
    'exam_gate',
    'exam_bitsat',
    'crs_btech_cse',
    'crs_btech_ai',
    'crs_mbbs',
    'crs_bpharm',
    'crs_mba',
    'crs_ballb',
    'crs_bcom_hons',
    'crs_bsc_nursing',
    'crs_ba_econ',
    'crs_bdes',
    'crs_dip_eng',
    'col_iit_bombay',
    'col_aiims_delhi',
    'col_iim_ahmedabad',
    'col_nlsiu_bengaluru',
    'col_nit_trichy',
    'col_srcc_du',
    'col_presidency_kolkata',
    'col_ict_mumbai',
    'col_bits_pilani',
    'col_jadavpur_univ',
    'col_nid_ahmedabad',
    'col_gp_pune',
    'col_gla_mathura',
    'guide_cse_ai',
    'guide_medicine',
    'guide_management',
    'guide_law',
    'guide_design',
    'sch_nsp_central',
    'sch_pragati_aicte',
    'sch_inspire_she',
    'sch_vidyalakshmi_loan',
    'sch_mahadbt_ebc',
    'sch_ffe_stem',
    'aupd_josaa_docs',
    'aupd_mcc_neet',
    'aupd_cuet_csas',
  ]),
};

const demoUserIds = new Set([
  'usr_22b030149',
  'stu_aditya',
  'stu_ananya',
  'stu_rohan',
  'stu_meera',
  'stu_kabir',
  'adm-super-1',
  'adm-content-1',
  'adm-mod-1',
  'adm-support-1',
]);

const allSeededRecordIds = new Set(
  Object.values(seededRecordIds).flatMap((ids) => Array.from(ids))
);

const demoOwnerFields = [
  'authorId',
  'userId',
  'studentId',
  'senderId',
  'ownerId',
  'adminId',
];

export interface DemoCleanupResult<T> {
  state: T;
  removedRecords: number;
}

export function removeSeededDemoRecords<T>(moduleKey: string, input: T): DemoCleanupResult<T> {
  const knownIds = seededRecordIds[moduleKey] || new Set<string>();
  let removedRecords = 0;

  const isSeedRecord = (value: Record<string, unknown>): boolean => {
    const id = typeof value.id === 'string' ? value.id : '';
    return (
      knownIds.has(id) ||
      /(?:^|[_-])(demo|seed|sample)(?:[_-]|$)/i.test(id) ||
      value.isDemoRecord === true ||
      value.isDemoProfile === true ||
      value.isDemoCommunity === true ||
      value.isDemoContent === true ||
      (moduleKey === 'campus_life' &&
        typeof value.eventId === 'string' &&
        seededRecordIds.campus_life.has(value.eventId)) ||
      demoOwnerFields.some((field) => typeof value[field] === 'string' && demoUserIds.has(value[field] as string)) ||
      ['createdBy', 'uploadedBy'].some((field) =>
        typeof value[field] === 'string' && /system (demo )?seed/i.test(value[field] as string)
      )
    );
  };

  const clean = (value: unknown): unknown => {
    if (Array.isArray(value)) {
      return value.flatMap((item) => {
        if (typeof item === 'string' && (demoUserIds.has(item) || knownIds.has(item))) {
          removedRecords++;
          return [];
        }
        if (item && typeof item === 'object' && !Array.isArray(item) && isSeedRecord(item as Record<string, unknown>)) {
          removedRecords++;
          return [];
        }
        return [clean(item)];
      });
    }
    if (value && typeof value === 'object') {
      const entries = Object.entries(value as Record<string, unknown>)
        .filter(([key]) => {
          const shouldRemove =
            demoUserIds.has(key) ||
            knownIds.has(key) ||
            /(?:^|[_-])(demo|seed|sample)(?:[_-]|$)/i.test(key);
          if (shouldRemove) removedRecords++;
          return !shouldRemove;
        })
        .map(([key, child]) => {
          if (typeof child === 'string' && /Id$/.test(key) && allSeededRecordIds.has(child)) {
            removedRecords++;
            return [key, ''];
          }
          return [key, clean(child)];
        });
      return Object.fromEntries(entries);
    }
    return value;
  };

  return { state: clean(input) as T, removedRecords };
}
