import type { Locale } from '../errors';

interface BrokerageLocaleCopy {
  overview: {
    heroSubtitle: string;
    verifiedBadge: string;
    kpis: {
      followedDevelopers: string;
      projectsDiscovered: string;
      savedItems: string;
      unreadAlerts: string;
      myLeads: string;
      myDeals: string;
      activeOffers: string;
      upcomingHint: string;
    };
    quickActions: {
      exploreMarketplace: string;
      myWorkspace: string;
      savedItems: string;
      companyProfile: string;
      alerts: string;
    };
    sections: {
      followedDevelopers: string;
      latestNotifications: string;
      myRecentActivity: string;
      teamSupervision: string;
    };
    empty: {
      followed: string;
      notifications: string;
      activity: string;
      teamActivity: string;
    };
  };
  workspace: {
    title: string;
    subtitle: string;
    tabs: {
      followed: string;
      saved: string;
      notifications: string;
      activity: string;
    };
    savedProjectsHeading: string;
    savedUnitsHeading: string;
    noSavedProjects: string;
    noSavedUnits: string;
  };
  team: {
    scopeLabels: Record<number, string>;
    scopedMembers: (count: number) => string;
    last7DaysActions: (count: number) => string;
    allMembers: string;
    columns: {
      member: string;
      team: string;
      follows: string;
      saved: string;
      actions7d: string;
    };
    unassignedTeam: string;
  };
  profile: {
    title: string;
    subtitle: string;
    verifiedDetails: string;
    legalName: string;
    country: string;
    goeic: string;
    vipStatus: string;
    vipActive: string;
    vipStandard: string;
    vipManagedNote: string;
    fields: {
      about: string;
      website: string;
      phone: string;
      email: string;
      city: string;
      specialization: string;
    };
    save: string;
    saving: string;
    savedToast: string;
  };
}

export const brokerageCopy: Record<Locale, BrokerageLocaleCopy> = {
  en: {
    overview: {
      heroSubtitle: 'Your live brokerage workspace, followed developers, saved inventory, and real-time updates.',
      verifiedBadge: 'Verified Brokerage',
      kpis: {
        followedDevelopers: 'Followed Developers',
        projectsDiscovered: 'Visible Projects',
        savedItems: 'Saved Items',
        unreadAlerts: 'Unread Alerts',
        myLeads: 'My Leads (CIL)',
        myDeals: 'My Deals',
        activeOffers: 'Active Offers',
        upcomingHint: 'Live in Phase 13',
      },
      quickActions: {
        exploreMarketplace: 'Explore Marketplace',
        myWorkspace: 'My Workspace',
        savedItems: 'Saved Items',
        companyProfile: 'Company Profile',
        alerts: 'Alerts',
      },
      sections: {
        followedDevelopers: 'My Followed Developers',
        latestNotifications: 'Latest Notifications',
        myRecentActivity: 'My Activity Timeline',
        teamSupervision: 'Team Activity Overview',
      },
      empty: {
        followed: 'Follow developers in the marketplace to see their latest updates here.',
        notifications: 'No notifications yet.',
        activity: 'Your operational activity will appear here as you follow developers and save inventory.',
        teamActivity: 'No team activity recorded yet within your authorized scope.',
      },
    },
    workspace: {
      title: 'My Broker Workspace',
      subtitle: 'Your followed developers, bookmarked projects & units, alerts, and personal timeline.',
      tabs: {
        followed: 'Followed Developers',
        saved: 'Saved Inventory',
        notifications: 'Notifications',
        activity: 'My Activity',
      },
      savedProjectsHeading: 'Saved Projects',
      savedUnitsHeading: 'Saved Units',
      noSavedProjects: 'No saved projects yet.',
      noSavedUnits: 'No saved units yet.',
    },
    team: {
      scopeLabels: {
        1: 'Scope: Own Only',
        2: 'Scope: My Team',
        3: 'Scope: Whole Company',
      },
      scopedMembers: (count) => `${count} active broker(s) in scope`,
      last7DaysActions: (count) => `${count} actions (7d)`,
      allMembers: 'All members in scope',
      columns: {
        member: 'Broker',
        team: 'Team',
        follows: 'Follows',
        saved: 'Saved',
        actions7d: '7d Activity',
      },
      unassignedTeam: 'General',
    },
    profile: {
      title: 'Brokerage Company Profile',
      subtitle: 'Manage your company overview, contact details, and specialization.',
      verifiedDetails: 'Verified Registration Details (Read-Only)',
      legalName: 'Legal Name',
      country: 'Country',
      goeic: 'GOEIC Registry No.',
      vipStatus: 'Platform VIP Status',
      vipActive: 'Verified VIP Brokerage',
      vipStandard: 'Standard Approved Brokerage',
      vipManagedNote: 'Platform VIP status is verified and managed exclusively by platform administration.',
      fields: {
        about: 'About your brokerage',
        website: 'Website (https://...)',
        phone: 'Contact Phone',
        email: 'Official Email',
        city: 'City / Headquarters',
        specialization: 'Specialization (e.g., New Cairo, North Coast, Commercial)',
      },
      save: 'Save Profile',
      saving: 'Saving…',
      savedToast: 'Brokerage profile saved.',
    },
  },
  ar: {
    overview: {
      heroSubtitle: 'مكتبك العقاري الحي: المطورون المتابَعون، المحفوظات، التنبيهات اللحظية، ونشاط فريقك.',
      verifiedBadge: 'شركة تسويق معتمدة',
      kpis: {
        followedDevelopers: 'المطورون المتابَعون',
        projectsDiscovered: 'المشروعات المتاحة',
        savedItems: 'المحفوظات',
        unreadAlerts: 'إشعارات غير مقروءة',
        myLeads: 'عملائي (CIL)',
        myDeals: 'صفقاتي',
        activeOffers: 'العروض النشطة',
        upcomingHint: 'يتفعل في المرحلة 13',
      },
      quickActions: {
        exploreMarketplace: 'استكشاف السوق',
        myWorkspace: 'مساحتي الشخصية',
        savedItems: 'المحفوظات',
        companyProfile: 'ملف الشركة',
        alerts: 'الإشعارات',
      },
      sections: {
        followedDevelopers: 'المطورون الذين أتابعهم',
        latestNotifications: 'أحدث الإشعارات',
        myRecentActivity: 'سجل نشاطي',
        teamSupervision: 'متابعة نشاط الفريق',
      },
      empty: {
        followed: 'تابع المطورين في السوق العقاري لتظهر تحديثاتهم هنا مباشرة.',
        notifications: 'لا توجد إشعارات حتى الآن.',
        activity: 'سيظهر سجل نشاطك الحقيقي هنا عند متابعة المطورين أو حفظ الوحدات.',
        teamActivity: 'لا يوجد نشاط مسجل للفريق ضمن نطاق صلاحياتك بعد.',
      },
    },
    workspace: {
      title: 'مساحتي الشخصية (Broker)',
      subtitle: 'المطورون المتابَعون، المشروعات والوحدات المحفوظة، إشعاراتك، وخط نشاطك الزمني.',
      tabs: {
        followed: 'المطورون المتابَعون',
        saved: 'المحفوظات',
        notifications: 'الإشعارات',
        activity: 'نشاطي',
      },
      savedProjectsHeading: 'المشروعات المحفوظة',
      savedUnitsHeading: 'الوحدات المحفوظة',
      noSavedProjects: 'لا توجد مشروعات محفوظة بعد.',
      noSavedUnits: 'لا توجد وحدات محفوظة بعد.',
    },
    team: {
      scopeLabels: {
        1: 'النطاق: شخصي فقط',
        2: 'النطاق: فريقي الفرعي فقط',
        3: 'النطاق: كامل الشركة',
      },
      scopedMembers: (count) => `${count} وسيط نشط ضمن نطاقك`,
      last7DaysActions: (count) => `${count} نشاط (آخر 7 أيام)`,
      allMembers: 'كل أعضاء النطاق',
      columns: {
        member: 'الوسيط',
        team: 'الفريق',
        follows: 'المتابعات',
        saved: 'المحفوظات',
        actions7d: 'نشاط 7 أيام',
      },
      unassignedTeam: 'عام',
    },
    profile: {
      title: 'ملف شركة التسويق العقاري',
      subtitle: 'إدارة نبذة الشركة وبيانات التواصل والتخصصات العقارية.',
      verifiedDetails: 'بيانات التوثيق الرسمية (للقراءة فقط)',
      legalName: 'الاسم القانوني',
      country: 'الدولة',
      goeic: 'رقم سجل الوسطاء (GOEIC)',
      vipStatus: 'حالة باقة VIP',
      vipActive: 'شركة VIP معتمدة',
      vipStandard: 'شركة تسويق معتمدة',
      vipManagedNote: 'يتم تفعيل وإدارة شارة VIP المنصة حصرياً من خلال إدارة المنصة.',
      fields: {
        about: 'نبذة عن شركة التسويق',
        website: 'الموقع الإلكتروني (https://...)',
        phone: 'رقم التواصل',
        email: 'البريد الإلكتروني الرسمي',
        city: 'المدينة / المقر الرئيسي',
        specialization: 'التخصص العقاري (مثلاً: التجمع الخامس، الساحل الشمالي، تجاري)',
      },
      save: 'حفظ الملف',
      saving: 'جارٍ الحفظ…',
      savedToast: 'تم حفظ ملف شركة التسويق بنجاح.',
    },
  },
};
