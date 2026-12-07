// Each controller belongs to one readable unit-test group. CI checks for missing controllers.
export const controllerGroups = {
  auth: ['authController', 'adminAuthController', 'userController'],
  catalog: [
    'artCategoryController',
    'craftCategoryController',
    'artProductController',
    'craftProductController',
    'artistProfileController',
    'artistStoryController',
    'catalogController',
  ],
  content: [
    'eventController',
    'podcastController',
    'opportunityController',
    'newsController',
    'homeBannerController',
    'homeCraftController',
    'pageController',
    'mediaController',
    'dashboardController',
    'myController',
  ],
  inbox: ['enquiryController', 'submissionController', 'applicationController'],
  orders: ['orderController', 'deliveryController'],
  payments: ['paymentController'],
  commerce: ['commerceAdminController'],
};
