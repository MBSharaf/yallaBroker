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
      title: 'Company page',
      subtitle: 'What developers see about your company.',
      verifiedDetails: 'From your company papers',
      legalName: 'Legal name',
      country: 'Country',
      goeic: 'Brokers register (GOEIC)',
      vipStatus: 'VIP',
      vipActive: 'VIP company',
      vipStandard: 'Approved company',
      vipManagedNote: 'The platform team changes these after a review. Open a support ticket if something is wrong.',
      fields: {
        about: 'About the company',
        website: 'Website',
        phone: 'Phone',
        email: 'Email',
        city: 'City',
        specialization: 'Where and what you sell',
      },
      save: 'Save',
      saving: 'Saving…',
      savedToast: 'Saved.',
    },
  },
  ar: {
    overview: {
      heroSubtitle: 'المطورين اللي بتتابعهم، والمحفوظات، والإشعارات، وشغل فريقك.',
      verifiedBadge: 'شركة تسويق معتمدة',
      kpis: {
        followedDevelopers: 'مطورين بتتابعهم',
        projectsDiscovered: 'المشروعات المتاحة',
        savedItems: 'المحفوظات',
        unreadAlerts: 'إشعارات جديدة',
        myLeads: 'عملائي (CIL)',
        myDeals: 'صفقاتي',
        activeOffers: 'عروض شغالة',
      },
      quickActions: {
        exploreMarketplace: 'شوف السوق',
        myWorkspace: 'مساحتي الشخصية',
        savedItems: 'المحفوظات',
        companyProfile: 'ملف الشركة',
        alerts: 'الإشعارات',
      },
      sections: {
        followedDevelopers: 'المطورين اللي بتتابعهم',
        latestNotifications: 'أحدث الإشعارات',
        myRecentActivity: 'آخر شغلك',
        teamSupervision: 'شغل فريقك',
      },
      empty: {
        followed: 'تابع مطورين من السوق، وأخبارهم هتظهر هنا.',
        notifications: 'مفيش إشعارات لسه.',
        activity: 'لما تتابع مطور أو تحفظ وحدة هتلاقيها هنا.',
        teamActivity: 'فريقك لسه مابدأش شغل على المنصة.',
      },
    },
    workspace: {
      title: 'مساحتي الشخصية (Broker)',
      subtitle: 'المطورين اللي بتتابعهم، والمشروعات والوحدات المحفوظة، وإشعاراتك، وآخر شغلك.',
      tabs: {
        followed: 'مطورين بتتابعهم',
        saved: 'المحفوظات',
        notifications: 'الإشعارات',
        activity: 'نشاطي',
      },
      savedProjectsHeading: 'المشروعات المحفوظة',
      savedUnitsHeading: 'الوحدات المحفوظة',
      noSavedProjects: 'مفيش مشروعات محفوظة لسه.',
      noSavedUnits: 'مفيش وحدات محفوظة لسه.',
    },
    team: {
      scopeLabels: {
        1: 'بتشوف شغلك انت بس',
        2: 'بتشوف شغل فريقك بس',
        3: 'بتشوف شغل الشركة كلها',
      },
      scopedMembers: (count) => `بروكرز شغالين: ${count}`,
      last7DaysActions: (count) => `شغل آخر 7 أيام: ${count}`,
      allMembers: 'كل الفريق',
      columns: {
        member: 'البروكر',
        team: 'الفريق',
        follows: 'بيتابع',
        saved: 'المحفوظات',
        actions7d: 'شغل 7 أيام',
      },
      unassignedTeam: 'عام',
    },
    profile: {
      title: 'ملف الشركة',
      subtitle: 'اللي المطورين بيشوفوه عن شركتك.',
      verifiedDetails: 'من أوراق الشركة',
      legalName: 'الاسم القانوني',
      country: 'الدولة',
      goeic: 'سجل الوسطاء (GOEIC)',
      vipStatus: 'VIP',
      vipActive: 'شركة VIP',
      vipStandard: 'شركة معتمدة',
      vipManagedNote: 'فريق المنصة بس اللي بيغير البيانات دي بعد المراجعة. لو فيها غلط افتح تذكرة دعم.',
      fields: {
        about: 'نبذة عن الشركة',
        website: 'الموقع',
        phone: 'التليفون',
        email: 'الإيميل',
        city: 'المدينة',
        specialization: 'بتبيعوا إيه وفين؟',
      },
      save: 'احفظ',
      saving: 'بنحفظ…',
      savedToast: 'اتحفظ.',
    },
  },
};
