import NetInfo from "@react-native-community/netinfo";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/**
 * "Online" has to mean our own server answers. The default asks Google, so venue Wi-Fi that blocks
 * Google would hold every upload back, and Wi-Fi that reaches only Google would look fine.
 * Any answer below 500 proves the server was reached.
 */
if (url && key)
  NetInfo.configure({
    reachabilityUrl: `${url}/auth/v1/health`,
    reachabilityMethod: "GET",
    reachabilityHeaders: { apikey: key },
    reachabilityTest: async (response) => response.status < 500,
    reachabilityShortTimeout: 5_000,
    reachabilityLongTimeout: 30_000,
    reachabilityRequestTimeout: 8_000,
    useNativeReachability: false,
  });

export { NetInfo };
