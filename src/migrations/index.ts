import * as migration_20261128_170000_ai_settings from './20261128_170000_ai_settings';
import * as migration_20261123_152141_baseline from './20261123_152141_baseline';
import * as migration_20261123_152354_portal_dashboard from './20261123_152354_portal_dashboard';
import * as migration_20261123_155727_related_keywords from './20261123_155727_related_keywords';
import * as migration_20261123_163109_media_renditions from './20261123_163109_media_renditions';
import * as migration_20261123_164222_public_profiles from './20261123_164222_public_profiles';
import * as migration_20261123_171621_contact_messages from './20261123_171621_contact_messages';
import * as migration_20261123_172716_legacy_posts from './20261123_172716_legacy_posts';
import * as migration_20261123_173500_post_views from './20261123_173500_post_views';
import * as migration_20261123_182304_legacy_sidebar from './20261123_182304_legacy_sidebar';
import * as migration_20261124_060000_facebook_outbox from './20261124_060000_facebook_outbox';
import * as migration_20261124_070000_post_photo_caption from './20261124_070000_post_photo_caption';
import * as migration_20261124_100000_mgid_ad_slots from './20261124_100000_mgid_ad_slots';
import * as migration_20261124_110000_profile_contacts from './20261124_110000_profile_contacts';
import * as migration_20261127_153000_top_story from './20261127_153000_top_story';
import * as migration_20261127_160000_chatgpt_import from './20261127_160000_chatgpt_import';

export const migrations = [
  {
    up: migration_20261123_152141_baseline.up,
    down: migration_20261123_152141_baseline.down,
    name: '20261123_152141_baseline',
  },
  {
    up: migration_20261123_152354_portal_dashboard.up,
    down: migration_20261123_152354_portal_dashboard.down,
    name: '20261123_152354_portal_dashboard',
  },
  {
    up: migration_20261123_155727_related_keywords.up,
    down: migration_20261123_155727_related_keywords.down,
    name: '20261123_155727_related_keywords',
  },
  {
    up: migration_20261123_163109_media_renditions.up,
    down: migration_20261123_163109_media_renditions.down,
    name: '20261123_163109_media_renditions',
  },
  {
    up: migration_20261123_164222_public_profiles.up,
    down: migration_20261123_164222_public_profiles.down,
    name: '20261123_164222_public_profiles',
  },
  {
    up: migration_20261123_171621_contact_messages.up,
    down: migration_20261123_171621_contact_messages.down,
    name: '20261123_171621_contact_messages',
  },
  {
    up: migration_20261123_172716_legacy_posts.up,
    down: migration_20261123_172716_legacy_posts.down,
    name: '20261123_172716_legacy_posts',
  },
  {
    up: migration_20261123_173500_post_views.up,
    down: migration_20261123_173500_post_views.down,
    name: '20261123_173500_post_views',
  },
  {
    up: migration_20261123_182304_legacy_sidebar.up,
    down: migration_20261123_182304_legacy_sidebar.down,
    name: '20261123_182304_legacy_sidebar',
  },
  {
    up: migration_20261124_060000_facebook_outbox.up,
    down: migration_20261124_060000_facebook_outbox.down,
    name: '20261124_060000_facebook_outbox',
  },
  {
    up: migration_20261124_070000_post_photo_caption.up,
    down: migration_20261124_070000_post_photo_caption.down,
    name: '20261124_070000_post_photo_caption',
  },
  {
    up: migration_20261124_100000_mgid_ad_slots.up,
    down: migration_20261124_100000_mgid_ad_slots.down,
    name: '20261124_100000_mgid_ad_slots',
  },
  {
    up: migration_20261124_110000_profile_contacts.up,
    down: migration_20261124_110000_profile_contacts.down,
    name: '20261124_110000_profile_contacts',
  },
  {
    up: migration_20261127_153000_top_story.up,
    down: migration_20261127_153000_top_story.down,
    name: '20261127_153000_top_story',
  },
  {
    up: migration_20261127_160000_chatgpt_import.up,
    down: migration_20261127_160000_chatgpt_import.down,
    name: '20261127_160000_chatgpt_import',
  },
  {
    up: migration_20261128_170000_ai_settings.up,
    down: migration_20261128_170000_ai_settings.down,
    name: '20261128_170000_ai_settings',
  },
];
