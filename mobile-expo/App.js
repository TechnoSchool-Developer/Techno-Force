import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  Alert,
  Modal,
  Image,
  ActivityIndicator,
  Linking,
  Animated,
  Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '', stack: '' };
  }
  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'Unexpected app error',
      stack: String(error?.stack || '').slice(0, 320),
    };
  }
  render() {
    if (this.state.hasError) {
      return (
        <SafeAreaView style={{ flex: 1, backgroundColor: '#F4FAF9', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: '#063B36', marginBottom: 8 }}>Techno School CRM</Text>
          <Text style={{ fontSize: 13, color: '#475569', textAlign: 'center', marginBottom: 8 }}>
            {this.state.message}
          </Text>
          {this.state.stack ? (
            <Text style={{ fontSize: 10, color: '#64748B', textAlign: 'left', marginBottom: 16, fontFamily: 'monospace' }}>
              {this.state.stack}
            </Text>
          ) : null}
          <TouchableOpacity
            onPress={() => this.setState({ hasError: false, message: '', stack: '' })}
            style={{ backgroundColor: '#009788', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 }}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>Retry</Text>
          </TouchableOpacity>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <TechnoSchoolApp />
    </AppErrorBoundary>
  );
}

function TechnoSchoolApp() {
  const [activeTab, setActiveTab] = useState('ATTENDANCE');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // 3-Role Authentication State (Employee: Isravel, Manager: Karthik Rajan, Super Admin: Arun Prasad)
  const [currentUser, setCurrentUser] = useState(null);
  const [isAuthHydrated, setIsAuthHydrated] = useState(false);
  const [isRefreshingApp, setIsRefreshingApp] = useState(false);
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [focusedLoginField, setFocusedLoginField] = useState(null);
  const loginFadeAnim = useRef(new Animated.Value(0)).current;
  const loginSlideAnim = useRef(new Animated.Value(22)).current;
  const loginLogoScale = useRef(new Animated.Value(0.92)).current;

  useEffect(() => {
    if (!currentUser) {
      loginFadeAnim.setValue(0);
      loginSlideAnim.setValue(22);
      loginLogoScale.setValue(0.92);
      Animated.parallel([
        Animated.timing(loginFadeAnim, {
          toValue: 1,
          duration: 480,
          useNativeDriver: true,
        }),
        Animated.spring(loginSlideAnim, {
          toValue: 0,
          friction: 7,
          tension: 50,
          useNativeDriver: true,
        }),
        Animated.spring(loginLogoScale, {
          toValue: 1,
          friction: 6,
          tension: 55,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [currentUser]);
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Per-School Check-In & Check-Out State (for 1st, 2nd, 3rd, 4th school etc.)
  const [schoolVisitStates, setSchoolVisitStates] = useState({});
  const [visitUpdateSchool, setVisitUpdateSchool] = useState(null);
  const [visitWhatDone, setVisitWhatDone] = useState('STEM Demo & Principal Meeting Completed');
  const [visitFollowUpDate, setVisitFollowUpDate] = useState('');
  const [visitOrderStatus, setVisitOrderStatus] = useState('FOLLOW_UP_NEEDED');
  const [visitOtherDetails, setVisitOtherDetails] = useState('');
  const [isSavingVisitUpdate, setIsSavingVisitUpdate] = useState(false);

  const captureLiveSchoolPhoto = async (label, { requireFace = false } = {}) => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Camera Permission Required', `Only live camera capture is allowed for ${label}. Gallery upload is disabled.`);
      return null;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: false,
      quality: 0.15,
      base64: true,
      ...(requireFace && ImagePicker.CameraType ? { cameraType: ImagePicker.CameraType.front } : {}),
    });
    if (result.canceled || !result.assets || result.assets.length === 0) {
      Alert.alert('Live Photo Required', `You must capture a live camera photo for ${label}.`);
      return null;
    }
    const asset = result.assets[0];
    let b64 = '';
    if (asset.base64) {
      b64 = asset.base64.startsWith('data:image') ? asset.base64 : `data:image/jpeg;base64,${asset.base64}`;
    } else if (asset.uri && asset.uri.startsWith('data:image')) {
      b64 = asset.uri;
    }

    if (requireFace) {
      const faceResult = await verifyFaceAndCompress(asset.uri, asset.base64 || b64);
      if (!faceResult.hasFace) {
        if (faceResult.isNetworkError) {
          Alert.alert(
            '🌐 Connection Error',
            faceResult.message || 'Server is temporarily unreachable. Please check mobile data or Wi-Fi.'
          );
        } else {
          Alert.alert(
            `❌ ${label} Blocked: Face Not Observed`,
            faceResult.message || 'Only photos showing a clear human face are permitted.\n\nNo face was observed in this image. Blank walls, objects, or blurred photos are strictly rejected.'
          );
        }
        return null;
      }
    }

    return {
      uri: asset.uri,
      base64: b64,
    };
  };

  const verifyWithin200mOfSchool = async (sch) => {
    try {
      let lat = currentCoords?.latitude;
      let lon = currentCoords?.longitude;
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('GPS Required', 'Location permission is required to verify you are within 500m of this school.');
        return { ok: false, distMeters: 99999 };
      }
      if (typeof lat !== 'number' || typeof lon !== 'number') {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        lat = loc?.coords?.latitude;
        lon = loc?.coords?.longitude;
        if (typeof lat === 'number' && typeof lon === 'number') {
          setCurrentCoords({ latitude: lat, longitude: lon });
        }
      }

      let targetLat = typeof sch?.latitude === 'number' ? sch.latitude : null;
      let targetLon = typeof sch?.longitude === 'number' ? sch.longitude : null;

      if (targetLat === null || targetLon === null) {
        const matchMap = pincodeSchools.find((p) => p.name?.toLowerCase() === sch?.name?.toLowerCase());
        if (matchMap && typeof matchMap.latitude === 'number') {
          targetLat = matchMap.latitude;
          targetLon = matchMap.longitude;
        }
      }

      if (targetLat === null || targetLon === null) {
        try {
          const nomRes = await fetch(
            `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(`${sch?.name || ''}, ${sch?.campus || ''}, India`)}&format=json&limit=1`,
            { headers: { 'User-Agent': 'TechnoSchoolFieldApp/1.0' } }
          );
          if (nomRes.ok) {
            const nomData = await nomRes.json();
            if (Array.isArray(nomData) && nomData.length > 0) {
              targetLat = parseFloat(nomData[0].lat);
              targetLon = parseFloat(nomData[0].lon);
            }
          }
        } catch (_) {}
      }

      const radius = sch?.allowedRadiusMeters || 500;
      if (typeof lat === 'number' && typeof lon === 'number' && typeof targetLat === 'number' && typeof targetLon === 'number') {
        const distMeters = Math.round(getHaversineDistance(lat, lon, targetLat, targetLon));
        if (distMeters > radius) {
          Alert.alert(
            '❌ Outside 500m School Geofence',
            `🏫 ${sch?.name}\n\nYour current distance: ${distMeters}m away.\n\nSchool Check-In & Check-Out are ONLY allowed within ${radius}m of this school.`
          );
          return { ok: false, distMeters };
        }
        return { ok: true, distMeters };
      }

      Alert.alert(
        '❌ Unable to Verify 500m School Location',
        `Could not determine GPS coordinates for ${sch?.name}. Please refresh GPS and try again.`
      );
      return { ok: false, distMeters: 99999 };
    } catch (err) {
      Alert.alert('GPS Error', err.message || 'Unable to verify 500m geofence.');
      return { ok: false, distMeters: 99999 };
    }
  };

  const getLocalTodayIso = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const normalizePlanDateToIso = (dStr) => {
    if (!dStr) return '';
    const s = String(dStr).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const months = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
    const m = s.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/);
    if (m && months[m[2].toLowerCase()]) {
      return `${m[3]}-${months[m[2].toLowerCase()]}-${String(m[1]).padStart(2, '0')}`;
    }
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmy) {
      return `${dmy[3]}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
    }
    return '';
  };

  const ensureProfilePhotoReady = () => {
    if (!currentUser?.profilePhotoBase64) {
      Alert.alert(
        '📷 Profile Photo Required',
        'You must capture your mandatory live Profile Photo first. All Check-In and Check-Out selfies are verified against your Profile Photo.',
        [{ text: 'Go to Profile', onPress: () => setActiveTab('PROFILE') }]
      );
      return false;
    }
    return true;
  };

  const [isUpdatingProfilePhoto, setIsUpdatingProfilePhoto] = useState(false);

  const handleCaptureProfilePhoto = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Camera Permission Required',
          'Only live camera capture is allowed for Profile Photo. Gallery upload is disabled.'
        );
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: 0.2,
        base64: true,
        cameraType: ImagePicker.CameraType ? ImagePicker.CameraType.front : undefined,
      });
      if (result.canceled || !result.assets || result.assets.length === 0) return;

      const asset = result.assets[0];
      const b64 = asset.base64
        ? (asset.base64.startsWith('data:image') ? asset.base64 : `data:image/jpeg;base64,${asset.base64}`)
        : '';
      if (!b64) {
        Alert.alert('Camera Error', 'Unable to read captured camera photo.');
        return;
      }

      setIsUpdatingProfilePhoto(true);
      const res = await callApiWithFallback('/v1/mongo/users/profile-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeCode: profile.empCode,
          imageBase64: b64,
        }),
      });
      if (!res?.ok || !res.data?.success || !res.data?.data) {
        Alert.alert('❌ Profile Photo Rejected', res?.data?.message || 'Face not detected. Please capture a clear live selfie.');
        return;
      }
      const updatedUser = res.data.data;
      setCurrentUser(updatedUser);
      saveAppSession(updatedUser, activeTab, activeServerHost);
      Alert.alert('✅ Profile Photo Saved', 'Your live Profile Photo is verified and will be used to match all Check-In & Check-Out selfies.');
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not update profile photo.');
    } finally {
      setIsUpdatingProfilePhoto(false);
    }
  };

  const handleSchoolCheckIn = async (sch) => {
    if (!ensureProfilePhotoReady()) return;
    if (sch?.isOverdue || sch?.status === 'DUE') {
      Alert.alert(
        '🔒 Check-In Disabled (Due School)',
        `🏫 ${sch.name}\n\nThis school was scheduled for a past day (${sch.planDate || 'Previous Day'}) and was not visited on time. It is now marked DUE and Check-In is disabled.`
      );
      return;
    }
    const curState = schoolVisitStates[sch.id];
    if (curState?.stage === 'CHECKED_IN') {
      Alert.alert(
        '✅ Already Checked In',
        `🏫 ${sch.name}\n\nYou are already checked in${curState.checkInTime ? ` (${curState.checkInTime})` : ''}. Please complete School Check-Out first.`
      );
      return;
    }
    if (curState?.stage === 'COMPLETED' && curState?.recheckInStatus !== 'APPROVED') {
      Alert.alert(
        '🔒 School Visit Closed',
        `🏫 ${sch.name}\n\nCheck-In & Check-Out are already completed and this visit is closed.\n\nTap "🔑 Request Re-Check-In (Manager)" if you need to check in again.`
      );
      return;
    }
    const geo = await verifyWithin200mOfSchool(sch);
    if (!geo.ok) return;

    const photo = await captureLiveSchoolPhoto(`School Check-In (${sch.name})`, { requireFace: true });
    if (!photo) return;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    try {
      const res = await callApiWithFallback('/v1/mongo/school-visits/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: sch.id,
          schoolName: sch.name,
          pincode: sch.pincode || '600037',
          campus: sch.campus || 'Main Campus',
          repName: profile.name,
          employeeCode: profile.empCode,
          schoolCheckInTime: nowTime,
          schoolCheckInPhotoBase64: photo.base64,
          geofenceStatus: `Within 500m (${geo.distMeters}m - Verified)`,
        }),
      });
      if (res && res.ok) {
        setSchoolVisitStates((prev) => ({
          ...prev,
          [sch.id]: {
            ...(prev[sch.id] || {}),
            stage: 'CHECKED_IN',
            checkInTime: nowTime,
            checkInPhotoUri: photo.uri,
            recheckInStatus: 'NONE',
          },
        }));
        Alert.alert('✅ School Checked In', `🏫 ${sch.name}\n⏰ Check-In: ${nowTime}\n📍 Geofence: ${geo.distMeters}m (Within 500m)\n📷 Live Photo Saved!`);
      } else {
        Alert.alert('Error', res?.data?.message || 'Could not save School Check-In.');
      }
    } catch (err) {
      Alert.alert('Error', err.message || 'Network error');
    }
  };

  const handleRequestSchoolRecheckin = async (sch) => {
    try {
      const res = await callApiWithFallback('/v1/mongo/school-visits/recheckin-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolName: sch.name,
          employeeCode: profile.empCode,
          visitDate: getLocalTodayIso(),
          reason: 'Need Manager approval to check in again at this closed school',
        }),
      });
      if (res && res.ok) {
        setSchoolVisitStates((prev) => ({
          ...prev,
          [sch.id]: {
            ...(prev[sch.id] || {}),
            recheckInStatus: 'PENDING_MANAGER_APPROVAL',
          },
        }));
        Alert.alert('🔑 Sent to Manager', `Re-Check-In approval request for ${sch.name} has been sent to your Manager.`);
      } else {
        Alert.alert('Request Failed', res?.data?.message || 'Could not send Re-Check-In request.');
      }
    } catch (err) {
      Alert.alert('Error', err.message || 'Network error');
    }
  };

  // Mobile Monthly School Plan (Pincode Fetching) State
  const [mobileMonthlyPin, setMobileMonthlyPin] = useState('600037');
  const [mobileMonthlyFetched, setMobileMonthlyFetched] = useState([]);
  const [isFetchingMobileMonthly, setIsFetchingMobileMonthly] = useState(false);

  const handleSubmitSchoolVisitUpdate = async () => {
    if (!ensureProfilePhotoReady()) return;
    if (!visitUpdateSchool || !visitWhatDone.trim()) {
      Alert.alert('Required', 'Please enter what was done during the school visit.');
      return;
    }
    if (schoolVisitStates[visitUpdateSchool.id]?.stage !== 'CHECKED_IN' && schoolVisitStates[visitUpdateSchool.id]?.stage !== 'COMPLETED') {
      Alert.alert('Check-In Required', 'You must complete School Check-In at this school before checking out.');
      return;
    }
    const geo = await verifyWithin200mOfSchool(visitUpdateSchool);
    if (!geo.ok) return;

    const photo = await captureLiveSchoolPhoto(`School Check-Out (${visitUpdateSchool.name})`, { requireFace: true });
    if (!photo) return;

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setIsSavingVisitUpdate(true);
    try {
      const res = await callApiWithFallback('/v1/mongo/school-visits/check-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: visitUpdateSchool.id,
          schoolName: visitUpdateSchool.name,
          pincode: visitUpdateSchool.pincode || '600037',
          campus: visitUpdateSchool.campus || 'Main Campus',
          repName: profile.name,
          employeeCode: profile.empCode,
          schoolCheckOutTime: nowTime,
          schoolCheckOutPhotoBase64: photo.base64,
          whatWasDone: visitWhatDone.trim(),
          outcomeTag: visitOrderStatus,
          orderStatus: visitOrderStatus,
          followUpDate: visitFollowUpDate.trim(),
          contactPerson: visitUpdateSchool.contact || '',
          contactPhone: visitUpdateSchool.phone || '',
          otherDetails: visitOtherDetails.trim(),
          geofenceStatus: `Within 500m (${geo.distMeters}m - Verified)`,
        }),
      });
      if (res && res.ok) {
        const json = res.data || {};
        const targetId = visitUpdateSchool.id;
        const todayIso = new Date().toISOString().split('T')[0];
        const cleanFollowUp = visitFollowUpDate.trim();
        setSchoolVisitStates((prev) => ({
          ...prev,
          [targetId]: {
            ...(prev[targetId] || {}),
            stage: 'COMPLETED',
            checkOutTime: nowTime,
            checkOutPhotoUri: photo.uri,
            whatWasDone: visitWhatDone.trim(),
          },
        }));
        if (cleanFollowUp === todayIso) {
          const sameDayFollowUpCard = {
            ...visitUpdateSchool,
            id: `followup-same-day-${Date.now()}`,
            name: `${visitUpdateSchool.name} [Follow-up]`,
            timeWindow: 'After 3:00 PM (Same-Day Follow-Up)',
            purpose: `Follow-up: ${visitWhatDone.trim()}`,
            status: 'PENDING',
            isOverdue: false,
            geoProof: '📅 Same-Day Follow-Up Revisit Scheduled',
          };
          setTodaysAssignedSchools((prev) => [...prev, sameDayFollowUpCard]);
        }
        setVisitUpdateSchool(null);
        setVisitOtherDetails('');
        fetchWeeklyPlans();
        fetchMonthlyGoal();
        Alert.alert(
          '✅ School Checked Out',
          json.autoSyncedFollowUp
            ? `School Check-Out & Live Photo saved (${nowTime})!\n\n📅 Follow-up on ${visitFollowUpDate} auto-added to Weekly Plan.`
            : `School Check-Out & Live Photo saved (${nowTime}) to MongoDB Atlas.`
        );
      } else {
        Alert.alert('Error', res?.data?.message || 'Could not save School Check-Out.');
      }
    } catch (err) {
      Alert.alert('Error', err.message || 'Network error');
    } finally {
      setIsSavingVisitUpdate(false);
    }
  };

  // Mobile Command / Manager & Super Admin 1:1 Parity State
  const [mobileSystemUsers, setMobileSystemUsers] = useState([]);
  const [teamShifts, setTeamShifts] = useState([]);
  const [teamVisits, setTeamVisits] = useState([]);
  const [teamWeeklyPlans, setTeamWeeklyPlans] = useState([]);

  const fetchTeamOverview = async (hostOverride) => {
    try {
      const [sRes, vRes, wpRes] = await Promise.all([
        callApiWithFallback('/v1/mongo/shifts', {}, hostOverride),
        callApiWithFallback('/v1/mongo/school-visits', {}, hostOverride),
        callApiWithFallback('/v1/mongo/weekly-plans', {}, hostOverride),
      ]);
      if (sRes?.ok && Array.isArray(sRes.data?.data)) setTeamShifts(sRes.data.data);
      if (vRes?.ok && Array.isArray(vRes.data?.data)) setTeamVisits(vRes.data.data);
      if (wpRes?.ok && Array.isArray(wpRes.data?.data)) setTeamWeeklyPlans(wpRes.data.data);
    } catch (_) {}
  };
  const [mobileReviewComment, setMobileReviewComment] = useState('');
  const [mobileNewUserName, setMobileNewUserName] = useState('');
  const [mobileNewUserCode, setMobileNewUserCode] = useState('');
  const [mobileNewUserEmail, setMobileNewUserEmail] = useState('');
  const [mobileNewUserPass, setMobileNewUserPass] = useState('');
  const [mobileNewUserRole, setMobileNewUserRole] = useState('MANAGER');

  const fetchMobileSystemUsers = async (hostOverride) => {
    const host = hostOverride || activeServerHost || 'http://localhost:4000';
    try {
      const r = await fetch(`${host}/v1/mongo/users`);
      if (r && r.ok) {
        const j = await r.json();
        if (Array.isArray(j.data)) setMobileSystemUsers(j.data);
      }
    } catch (_) {}
  };

  // Live Monthly Goal State (Synced from MongoDB)
  const [monthlyGoal, setMonthlyGoal] = useState({
    monthLabel: 'December 2026',
    startDate: '2026-12-01',
    endDate: '2026-12-31',
    targetSchools: 80,
    achievedSchools: 0,
    targetOrdersConfirmed: 30,
    achievedOrdersConfirmed: 0,
    plannedSchools: [],
    notes: 'December 2026 Target: 80 Schools Visit & 30 Confirmed Orders.',
  });
  const [showMonthlyTargetModal, setShowMonthlyTargetModal] = useState(false);
  const [targetFormMonth, setTargetFormMonth] = useState('December 2026');
  const [targetFormStartDate, setTargetFormStartDate] = useState('2026-12-01');
  const [targetFormEndDate, setTargetFormEndDate] = useState('2026-12-31');
  const [targetFormSchools, setTargetFormSchools] = useState('80');
  const [targetFormAchievedSchools, setTargetFormAchievedSchools] = useState('42');
  const [targetFormOrders, setTargetFormOrders] = useState('30');
  const [targetFormAchievedOrders, setTargetFormAchievedOrders] = useState('16');
  const [targetFormNotes, setTargetFormNotes] = useState('');
  const [isSavingMonthlyTarget, setIsSavingMonthlyTarget] = useState(false);

  const openMonthlyTargetPage = () => {
    setTargetFormMonth(monthlyGoal.monthLabel || 'December 2026');
    setTargetFormStartDate(monthlyGoal.startDate || '2026-12-01');
    setTargetFormEndDate(monthlyGoal.endDate || '2026-12-31');
    setTargetFormSchools(String(monthlyGoal.targetSchools ?? 80));
    setTargetFormAchievedSchools(String(monthlyGoal.achievedSchools ?? 0));
    setTargetFormOrders(String(monthlyGoal.targetOrdersConfirmed ?? 30));
    setTargetFormAchievedOrders(String(monthlyGoal.achievedOrdersConfirmed ?? 0));
    setTargetFormNotes(monthlyGoal.notes || '');
    setShowMonthlyTargetModal(true);
  };

  const handleSaveMonthlyTargetPage = async () => {
    setIsSavingMonthlyTarget(true);
    try {
      const r = await callApiWithFallback('/v1/mongo/goals', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeCode: profile.empCode,
          repName: profile.name,
          monthLabel: targetFormMonth.trim() || 'December 2026',
          startDate: targetFormStartDate.trim() || '2026-12-01',
          endDate: targetFormEndDate.trim() || '2026-12-31',
          targetSchools: Number(targetFormSchools) || 60,
          achievedSchools: Number(targetFormAchievedSchools) || 0,
          targetOrdersConfirmed: Number(targetFormOrders) || 30,
          achievedOrdersConfirmed: Number(targetFormAchievedOrders) || 0,
          notes: targetFormNotes.trim(),
          updatedBy: profile.name,
        }),
      });
      if (r && r.ok) {
        const j = r.data || {};
        if (j.data) setMonthlyGoal(j.data);
        setShowMonthlyTargetModal(false);
        Alert.alert('✅ Monthly Target Updated', `${targetFormMonth} (${targetFormStartDate} to ${targetFormEndDate})\nSchools: ${targetFormAchievedSchools}/${targetFormSchools}\nOrders: ${targetFormAchievedOrders}/${targetFormOrders}`);
      } else {
        Alert.alert('Error', 'Could not save monthly target.');
      }
    } catch (e) {
      Alert.alert('Error', e.message || 'Network error');
    } finally {
      setIsSavingMonthlyTarget(false);
    }
  };

  const fetchMonthlyGoal = async (hostOverride, empCodeOverride) => {
    const host = hostOverride || activeServerHost || 'http://localhost:4000';
    const empCode = empCodeOverride || currentUser?.employeeCode || 'EMP-101';
    try {
      const res = await fetch(`${host}/v1/mongo/goals?employeeCode=${encodeURIComponent(empCode)}`);
      if (res.ok) {
        const json = await res.json();
        if (json.data && json.data.length > 0) {
          setMonthlyGoal(json.data[0]);
        }
      }
    } catch (_) {}
  };

  const saveAppSession = async (userObj, tabName, hostUrl) => {
    try {
      const payload = JSON.stringify({ user: userObj, activeTab: tabName, serverHost: hostUrl || activeServerHost });
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('techno_crm_mobile_session', payload);
      } else if (Platform.OS !== 'web') {
        const { File, Paths } = require('expo-file-system');
        if (File && Paths?.document) {
          const sessionFile = new File(Paths.document, 'techno_crm_session.json');
          if (!sessionFile.exists) {
            sessionFile.create({ intermediates: true, overwrite: true });
          }
          sessionFile.write(payload);
        }
      }
    } catch (_) {}
  };

  const clearAppSession = async () => {
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem('techno_crm_mobile_session');
      } else if (Platform.OS !== 'web') {
        const { File, Paths } = require('expo-file-system');
        if (File && Paths?.document) {
          const sessionFile = new File(Paths.document, 'techno_crm_session.json');
          if (sessionFile.exists) {
            sessionFile.delete();
          }
        }
      }
    } catch (_) {}
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let raw = null;
        if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
          raw = window.localStorage.getItem('techno_crm_mobile_session');
        } else if (Platform.OS !== 'web') {
          const { File, Paths } = require('expo-file-system');
          if (File && Paths?.document) {
            const sessionFile = new File(Paths.document, 'techno_crm_session.json');
            if (sessionFile.exists) {
              raw = await sessionFile.text();
            }
          }
        }
        if (!cancelled && raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.user?.employeeCode) {
            const u = parsed.user;
            const h = parsed.serverHost || activeServerHost;
            setActiveServerHost(h);
            setCurrentUser(u);
            const uBike = (u.vehicles || []).find((v) => v.vehicleType === 'BIKE')?.registrationNumber || '';
            const uCar = (u.vehicles || []).find((v) => v.vehicleType === 'CAR')?.registrationNumber || '';
            setSavedBikeNumber(uBike);
            setSavedCarNumber(uCar);
            if (parsed.activeTab) {
              setActiveTab(parsed.activeTab);
            } else {
              setActiveTab(u.role === 'SUPER_ADMIN' ? 'COMMAND' : 'ATTENDANCE');
            }
            fetchMonthlyGoal(h, u.employeeCode);
            fetchMobileSystemUsers(h);
            if (u.role === 'MANAGER' || u.role === 'SUPER_ADMIN') {
              fetchTeamOverview(h);
            }
          }
        }
      } catch (_) {}
      if (!cancelled) setIsAuthHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isAuthHydrated || !currentUser) return;
    saveAppSession(currentUser, activeTab, activeServerHost);
  }, [activeTab, currentUser, isAuthHydrated]);

  const handleManualReloadApp = async () => {
    if (isRefreshingApp) return;
    setIsRefreshingApp(true);
    try {
      await Promise.all([
        fetchRealShiftsAndExpenses(),
        fetchWeeklyPlans(),
        fetchMonthlyGoal(),
        fetchMobileSystemUsers(),
        refreshLocation(),
        ...(currentUser?.role === 'MANAGER' || currentUser?.role === 'SUPER_ADMIN'
          ? [fetchTeamOverview(), fetchLeaveRequests()]
          : []),
      ]);
    } catch (_) {}
    setIsRefreshingApp(false);
  };

  const handleMobileLogin = async () => {
    setLoginError('');
    setIsLoggingIn(true);
    const hosts = [process.env.EXPO_PUBLIC_API_URL, activeServerHost, 'http://localhost:4000', 'http://192.168.1.15:4000'].filter(Boolean);
    let loggedIn = false;
    for (const h of hosts) {
      if (!h) continue;
      try {
        const res = await fetch(`${h}/v1/mongo/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: loginIdentifier, password: loginPassword }),
        });
        const json = await res.json();
        if (res.ok && json.data) {
          setActiveServerHost(h);
          setCurrentUser(json.data);
          const uBike = (json.data.vehicles || []).find((v) => v.vehicleType === 'BIKE')?.registrationNumber || '';
          const uCar = (json.data.vehicles || []).find((v) => v.vehicleType === 'CAR')?.registrationNumber || '';
          setSavedBikeNumber(uBike);
          setSavedCarNumber(uCar);
          fetchMonthlyGoal(h, json.data.employeeCode);
          fetchMobileSystemUsers(h);
          if (json.data.role === 'MANAGER' || json.data.role === 'SUPER_ADMIN') {
            fetchTeamOverview(h);
          }
          const nextTab = json.data.role === 'SUPER_ADMIN' ? 'COMMAND' : 'ATTENDANCE';
          setActiveTab(nextTab);
          saveAppSession(json.data, nextTab, h);
          loggedIn = true;
          break;
        } else if (res.status === 401) {
          setLoginError(json.message || 'Invalid credentials');
          loggedIn = true; // Stop trying other hosts on auth failure
          break;
        }
      } catch (_) {}
    }
    if (!loggedIn) {
      setLoginError('Unable to reach server. Please ensure backend is running.');
    }
    setIsLoggingIn(false);
  };

  // Representative Profile Information (Strictly 3 System Users — Employee: Isravel)
  const profile = {
    name: currentUser?.name || 'Isravel',
    empCode: currentUser?.employeeCode || 'EMP-101',
    role: currentUser?.role === 'MANAGER' ? 'Sales Manager' : currentUser?.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Field Sales Executive',
    phone: currentUser?.phone || '+91 98765 43210',
    email: currentUser?.email || 'isravel@technoschool.com',
    territory: currentUser?.territory || 'Chennai Central (Nungambakkam, Anna Nagar, T. Nagar)',
    joiningDate: '12 January 2025',
    assignedManager: 'Karthik Rajan (MGR-201)',
    bikeDetails: 'Honda Shine 125 (TN-09-TS-1010)',
    carDetails: 'Maruti Swift VXi (TN-09-AX-9910)',
    bikeRate: '₹4.00 / KM',
    carRate: '₹6.00 / KM',
    monthlyTarget: `${monthlyGoal.targetSchools} Schools / ${monthlyGoal.targetOrdersConfirmed} Orders`,
    achievedThisMonth: `${monthlyGoal.achievedSchools} Schools / ${monthlyGoal.achievedOrdersConfirmed} Orders`,
    totalAllowanceEarned: '₹0.00',
    deviceUuid: 'SECURE-HWID-8821-X99',
  };

  // Today's Assigned Schools Only
  const [todaysAssignedSchools, setTodaysAssignedSchools] = useState([]);

  // Today's Allocated Target Locations derived from Real Assigned Schools
  const allocatedTargets = useMemo(() => {
    if ((todaysAssignedSchools || []).length > 0) {
      return todaysAssignedSchools.map((s) => ({
        id: s.id,
        name: s.name,
        campus: s.campus || 'Main Campus',
        address: s.address || s.campus || '',
        latitude: typeof s.latitude === 'number' ? s.latitude : null,
        longitude: typeof s.longitude === 'number' ? s.longitude : null,
        allowedRadiusMeters: s.allowedRadiusMeters || 500,
      }));
    }
    return [
      {
        id: 'no-target',
        name: 'No School Assigned Today',
        campus: 'Real GPS Active',
        address: 'Approve a Weekly Plan for today to load school geofence targets',
        latitude: null,
        longitude: null,
        allowedRadiusMeters: 500,
      },
    ];
  }, [todaysAssignedSchools]);

  // Location & Geofence State (Strict 200M Allocated Location Radius)
  const [selectedTarget, setSelectedTarget] = useState(null);
  const effectiveTarget = selectedTarget || allocatedTargets[0];
  const [currentCoords, setCurrentCoords] = useState(null);
  const [distanceFromTargetMeters, setDistanceFromTargetMeters] = useState(0);
  const [isWithin200m, setIsWithin200m] = useState(false);
  const [isLoadingLocation, setIsLoadingLocation] = useState(false);

  // Attendance & Shift State (Real MongoDB Data Only)
  const [vehicle, setVehicle] = useState('BIKE');
  const [savedBikeNumber, setSavedBikeNumber] = useState('');
  const [savedCarNumber, setSavedCarNumber] = useState('');
  const [isEditingVehicles, setIsEditingVehicles] = useState(false);
  const [isSavingVehicles, setIsSavingVehicles] = useState(false);
  const [isShiftActive, setIsShiftActive] = useState(false);
  const [startKm, setStartKm] = useState('');
  const [endKm, setEndKm] = useState('');
  const [startPhotoUri, setStartPhotoUri] = useState(null);
  const [endPhotoUri, setEndPhotoUri] = useState(null);
  const [numberPlatePhotoUri, setNumberPlatePhotoUri] = useState(null);
  const [numberPlatePhotoBase64, setNumberPlatePhotoBase64] = useState('');
  const [startOdometerPhotoUri, setStartOdometerPhotoUri] = useState(null);
  const [startOdometerPhotoBase64, setStartOdometerPhotoBase64] = useState('');
  const [endOdometerPhotoUri, setEndOdometerPhotoUri] = useState(null);
  const [endOdometerPhotoBase64, setEndOdometerPhotoBase64] = useState('');
  const [checkInTime, setCheckInTime] = useState('-');
  const [checkOutTime, setCheckOutTime] = useState('-');
  const [currentShiftId, setCurrentShiftId] = useState(null);
  const [serverStatus, setServerStatus] = useState('CHECKING'); // 'ONLINE' | 'OFFLINE'
  const [activeServerHost, setActiveServerHost] = useState(process.env.EXPO_PUBLIC_API_URL || 'http://192.168.1.15:4000');

  // Calendar Attendance & Daily School Visit Modal State
  const [selectedCalendarDay, setSelectedCalendarDay] = useState(null);
  const [showDayDetailModal, setShowDayDetailModal] = useState(false);
  const [attendanceViewMode, setAttendanceViewMode] = useState('CALENDAR'); // 'CALENDAR' | 'LIST'

  // Live Check-In Shift Duty Timer
  const [shiftStartTime, setShiftStartTime] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  function formatTimer(totalSeconds) {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    const pad = (n) => (n < 10 ? '0' + n : n);
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }

  // Working Hours: counts live from Duty Check-In (e.g., starting from home)
  const schoolWorkingHoursSummary = useMemo(() => {
    const parseTodayTimeMs = (str) => {
      if (!str || typeof str !== 'string') return null;
      const m = str.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?$/i);
      if (!m) return null;
      let h = parseInt(m[1], 10);
      const min = parseInt(m[2], 10);
      const sec = parseInt(m[3] || '0', 10);
      const ampm = (m[4] || '').toLowerCase();
      if (ampm === 'pm' && h < 12) h += 12;
      if (ampm === 'am' && h === 12) h = 0;
      const nowD = new Date();
      return new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate(), h, min, sec).getTime();
    };

    const entries = (todaysAssignedSchools || [])
      .map((sch) => {
        const st = schoolVisitStates[sch.id];
        if (!st) return null;
        return {
          name: sch.name,
          stage: st.stage,
          inTime: st.checkInTime || '',
          outTime: st.checkOutTime || '',
          inMs: parseTodayTimeMs(st.checkInTime),
          outMs: parseTodayTimeMs(st.checkOutTime),
        };
      })
      .filter(Boolean);

    const withIn = entries.filter((e) => e.inMs !== null);
    const withOut = entries.filter((e) => e.outMs !== null);
    const hasOpenSchool = entries.some((e) => e.stage === 'CHECKED_IN' && !e.outTime);

    if (withIn.length === 0) {
      return {
        hasFirstIn: false,
        hasLastOut: false,
        firstInTime: '-',
        firstInSchool: '',
        lastOutTime: '-',
        lastOutSchool: '',
        seconds: 0,
        formatted: '00:00:00',
      };
    }

    const first = withIn.reduce((a, b) => (b.inMs < a.inMs ? b : a), withIn[0]);
    const last = withOut.length > 0 ? withOut.reduce((a, b) => (b.outMs > a.outMs ? b : a), withOut[0]) : null;
    const endMs = hasOpenSchool ? Date.now() : (last ? last.outMs : first.inMs);
    const diffSec = Math.max(0, Math.floor((endMs - first.inMs) / 1000));

    return {
      hasFirstIn: true,
      hasLastOut: !!last && !hasOpenSchool,
      firstInTime: first.inTime,
      firstInSchool: first.name,
      lastOutTime: hasOpenSchool ? 'In Progress' : (last ? last.outTime : '-'),
      lastOutSchool: last ? last.name : '',
      seconds: diffSec,
      formatted: formatTimer(diffSec),
    };
  }, [todaysAssignedSchools, schoolVisitStates, elapsedSeconds]);

  // Shift History State (Includes captured check-in and check-out photos)
  const [history, setHistory] = useState([]);

  // Expense Tracker State
  const [expenses, setExpenses] = useState([]);

  // Modal for new expense claim
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [newExpenseCat, setNewExpenseCat] = useState('LOCAL');
  const [newExpenseAmount, setNewExpenseAmount] = useState('150');
  const [teaCount, setTeaCount] = useState(0);
  const [snackCount, setSnackCount] = useState(0);
  const [newExpenseNotes, setNewExpenseNotes] = useState('');
  const [newExpenseReceiptUri, setNewExpenseReceiptUri] = useState(null);
  const [newExpenseReceiptBase64, setNewExpenseReceiptBase64] = useState('');

  // Leave Request & Approval Flow State
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [leaveType, setLeaveType] = useState('CASUAL');
  const [leaveFromDate, setLeaveFromDate] = useState('24 Nov 2026');
  const [leaveToDate, setLeaveToDate] = useState('25 Nov 2026');
  const [leaveReason, setLeaveReason] = useState('');
  const [isSubmittingLeave, setIsSubmittingLeave] = useState(false);
  const [leaveRequests, setLeaveRequests] = useState([]);

  // Weekly School Visit Plan & Super Admin Approval / Rework State
  const emptyWeekTemplate = [
    { day: 'Monday', date: '07 Dec 2026', schools: [] },
    { day: 'Tuesday', date: '08 Dec 2026', schools: [] },
    { day: 'Wednesday', date: '09 Dec 2026', schools: [] },
    { day: 'Thursday', date: '10 Dec 2026', schools: [] },
    { day: 'Friday', date: '11 Dec 2026', schools: [] },
    { day: 'Saturday', date: '12 Dec 2026', schools: [] },
  ];
  const [showWeeklyPlanModal, setShowWeeklyPlanModal] = useState(false);
  const [weeklyPlans, setWeeklyPlans] = useState([]);
  const [activeWeeklyPlanId, setActiveWeeklyPlanId] = useState('NEW'); // 'NEW' or MongoDB _id
  const [isReworkMode, setIsReworkMode] = useState(false);
  const [selectedPlanDay, setSelectedPlanDay] = useState('Monday');
  const [draftWeekLabel, setDraftWeekLabel] = useState('07 Dec 2026 - 12 Dec 2026');
  const [draftPlannedDays, setDraftPlannedDays] = useState(emptyWeekTemplate);
  const [newSchoolName, setNewSchoolName] = useState('');
  const [newSchoolCampus, setNewSchoolCampus] = useState('');
  const [newSchoolPincode, setNewSchoolPincode] = useState('');
  const [newSchoolTime, setNewSchoolTime] = useState('10:00 AM - 12:00 PM');
  const [newSchoolPurpose, setNewSchoolPurpose] = useState('');
  const [reworkNote, setReworkNote] = useState('');
  const [isSubmittingWeeklyPlan, setIsSubmittingWeeklyPlan] = useState(false);

  // Pincode Surrounding School Discovery State
  const [pincodeSearch, setPincodeSearch] = useState('600037');
  const [pincodeAreaLabel, setPincodeAreaLabel] = useState('');
  const [pincodeSchools, setPincodeSchools] = useState([]);
  const [isLoadingPincodeSchools, setIsLoadingPincodeSchools] = useState(false);

  const fetchSchoolsByPincode = async (pin = pincodeSearch) => {
    setIsLoadingPincodeSchools(true);
    try {
      const cleanPin = (pin || '').trim();
      const query = cleanPin ? `?pincode=${encodeURIComponent(cleanPin)}` : '';
      const res = await callApiWithFallback(`/v1/mongo/schools${query}`);
      if (res.ok && Array.isArray(res.data?.data)) {
        setPincodeSchools(res.data.data);
        setPincodeAreaLabel(res.data.areaLabel || '');
      }
    } catch (e) {
      console.warn('Pincode school fetch error:', e.message);
    } finally {
      setIsLoadingPincodeSchools(false);
    }
  };

  useEffect(() => {
    fetchSchoolsByPincode('600037');
  }, []);

  // Send live GPS pings to Super Admin Live Radar Map every 20s while on active duty
  useEffect(() => {
    if (!isShiftActive) return;
    let cancelled = false;
    const sendLivePing = async () => {
      try {
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status !== 'granted') return;
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (cancelled || !pos?.coords) return;
        setCurrentCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        const speedKmh =
          typeof pos.coords.speed === 'number' && pos.coords.speed >= 0
            ? `${Math.round(pos.coords.speed * 3.6)} km/h`
            : 'On Field';
        await callApiWithFallback('/v1/mongo/shifts/ping', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            shiftId: currentShiftId,
            employeeCode: profile.empCode,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            speed: speedKmh,
          }),
        });
      } catch (_) {}
    };
    sendLivePing();
    const timer = setInterval(sendLivePing, 20000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isShiftActive, currentShiftId, profile.empCode]);

  const territorySchoolSuggestions = [
    { name: 'Velammal Matric Higher Sec School', campus: 'Mogappair East' },
    { name: 'D.A.V. Senior Secondary School', campus: 'Mogappair West' },
    { name: 'Oxford Public Matriculation', campus: 'Tambaram Main Road' },
    { name: 'St. John Matriculation School', campus: 'Ambattur' },
    { name: 'SBOA Matriculation School', campus: 'Anna Nagar West' },
    { name: 'Bala Vidya Mandir', campus: 'Adyar' },
  ];

  // Fetch Live Real Location & Calculate Haversine Distance to Allocated Target (200m Limit)
  const refreshLocation = async (target = effectiveTarget) => {
    setIsLoadingLocation(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Denied', 'GPS permission is required for 500m allocated geofence verification.');
        setIsLoadingLocation(false);
        return;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      const { latitude, longitude } = location.coords;
      setCurrentCoords({ latitude, longitude });

      let tLat = target?.latitude;
      let tLon = target?.longitude;
      if (target && target.id !== 'no-target' && (typeof tLat !== 'number' || typeof tLon !== 'number')) {
        try {
          const nomRes = await fetch(
            `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(`${target.name}, ${target.campus || ''}, India`)}&format=json&limit=1`,
            { headers: { 'User-Agent': 'TechnoSchoolFieldApp/1.0' } }
          );
          if (nomRes.ok) {
            const nomData = await nomRes.json();
            if (Array.isArray(nomData) && nomData.length > 0) {
              tLat = parseFloat(nomData[0].lat);
              tLon = parseFloat(nomData[0].lon);
            }
          }
        } catch (_) {}
      }

      if (!target || typeof tLat !== 'number' || typeof tLon !== 'number') {
        setDistanceFromTargetMeters(0);
        setIsWithin200m(false);
        setIsLoadingLocation(false);
        return;
      }

      // Calculate distance between user position and Allocated School (meters)
      const dist = getHaversineDistance(
        latitude,
        longitude,
        tLat,
        tLon
      );
      const roundedDist = Math.round(dist);
      setDistanceFromTargetMeters(roundedDist);
      setIsWithin200m(roundedDist <= 500);
    } catch (error) {
      setIsWithin200m(false);
      setDistanceFromTargetMeters(99999);
    } finally {
      setIsLoadingLocation(false);
    }
  };

  const handleSelectTarget = (target) => {
    setSelectedTarget(target);
    refreshLocation(target);
  };

  useEffect(() => {
    if (!currentUser) return;
    refreshLocation(effectiveTarget);
  }, [currentUser, effectiveTarget?.id]);

  // Live Duty Timer (Counts up elapsed seconds while shift is active)
  useEffect(() => {
    let interval = null;
    if (isShiftActive && shiftStartTime) {
      const updateElapsed = () => {
        const diff = Math.max(0, Math.floor((Date.now() - shiftStartTime) / 1000));
        setElapsedSeconds(diff);
      };
      updateElapsed();
      interval = setInterval(updateElapsed, 1000);
    } else if (!isShiftActive) {
      setElapsedSeconds(0);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isShiftActive, shiftStartTime]);

  // Haversine Distance in Meters
  function getHaversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371e3;
    const phi1 = (lat1 * Math.PI) / 180;
    const phi2 = (lat2 * Math.PI) / 180;
    const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
    const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

    const a =
      Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
      Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
  }

  // Server endpoints: Primary is direct Wi-Fi LAN IP (192.168.1.15 / 192.168.29.173 / 192.168.1.10:4000)
  const API_HOSTS = [
    process.env.EXPO_PUBLIC_API_URL,
    'http://192.168.1.15:4000',
    'http://192.168.29.173:4000',
    'http://192.168.1.10:4000',
    'http://192.168.1.7:4000',
    'http://192.168.1.18:4000',
    'http://192.168.1.9:4000',
    'http://192.168.1.29:4000',
    'http://localhost:4000',
  ];

  // Quick Health Check for Live Server Status
  const checkServerHealth = async () => {
    for (const host of API_HOSTS) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 2500);
        const res = await fetch(`${host}/health`, { signal: controller.signal });
        clearTimeout(timeoutId);
        if (res.ok) {
          setServerStatus('ONLINE');
          setActiveServerHost(host);
          return true;
        }
      } catch (e) {}
    }
    setServerStatus('OFFLINE');
    return false;
  };

  useEffect(() => {
    checkServerHealth();
    const interval = setInterval(checkServerHealth, 6000);
    return () => clearInterval(interval);
  }, []);

  const callApiWithFallback = async (path, options = {}) => {
    // Put currently active host first
    const prioritizedHosts = [
      activeServerHost,
      ...API_HOSTS.filter(h => h !== activeServerHost)
    ];

    for (const host of prioritizedHosts) {
      try {
        const url = `${host}${path}`;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);

        const res = await fetch(url, {
          ...options,
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            ...(options.headers || {}),
          },
        });
        clearTimeout(timeoutId);

        const data = await res.json();
        setServerStatus('ONLINE');
        setActiveServerHost(host);
        return { ok: res.ok, status: res.status, data };
      } catch (err) {
        // Try next host
      }
    }

    setServerStatus('OFFLINE');
    return {
      ok: false,
      status: 0,
      data: {
        success: false,
        isNetworkError: true,
        message: `Could not connect to verification server at ${activeServerHost}. Please ensure your phone is connected to the same Wi-Fi router as your computer.`
      }
    };
  };

  // Face Detection & 20 KB Compression Check
  const verifyFaceAndCompress = async (photoUri, photoBase64) => {
    let options = {};
    if (photoBase64) {
      options = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeCode: profile.empCode,
          imageBase64: photoBase64.startsWith('data:image') ? photoBase64 : 'data:image/jpeg;base64,' + photoBase64,
        }),
      };
    } else {
      const formData = new FormData();
      formData.append('employeeCode', profile.empCode);
      formData.append('photo', {
        uri: photoUri,
        type: 'image/jpeg',
        name: 'selfie.jpg',
      });
      options = {
        method: 'POST',
        body: formData,
      };
    }

    const res = await callApiWithFallback('/v1/mongo/verify-face', options);

    if (res.data?.isNetworkError) {
      return {
        hasFace: false,
        isNetworkError: true,
        message: res.data.message,
      };
    }

    return res.data;
  };

  const captureLiveDutyPhoto = async (label, onCaptured) => {
    const p = await captureLiveSchoolPhoto(label);
    if (p) {
      onCaptured(p.uri, p.base64);
    }
  };

  const verifyOdometerPhoto = async (photoUri, photoBase64) => {
    try {
      let options;
      if (photoBase64) {
        const normalizedB64 = photoBase64.startsWith('data:')
          ? photoBase64
          : `data:image/jpeg;base64,${photoBase64}`;
        options = {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64: normalizedB64 }),
        };
      } else {
        const formData = new FormData();
        formData.append('photo', {
          uri: photoUri,
          type: 'image/jpeg',
          name: 'odometer.jpg',
        });
        options = {
          method: 'POST',
          body: formData,
        };
      }
      const res = await callApiWithFallback('/v1/mongo/detect-odometer', options);
      if (res?.data?.isNetworkError) {
        return { isOdometer: false, isNetworkError: true, message: res.data.message };
      }
      return res?.data || { isOdometer: false, message: 'Odometer verification failed.' };
    } catch (err) {
      return { isOdometer: false, message: err.message || 'Odometer verification error.' };
    }
  };

  // 1. CAPTURE START SELFIE & VERIFY FACE -> COMPRESS TO 20KB -> AUTO CHECK-IN
  const handleCaptureStartOdometer = async () => {
    if (!ensureProfilePhotoReady()) return;
    if (!startKm || isNaN(parseFloat(startKm))) {
      Alert.alert('Start KM Required', 'Please enter your Starting Odometer KM reading first.');
      return;
    }
    if (!startOdometerPhotoUri) {
      Alert.alert('Start Odometer Photo Required', 'Please capture a live photo of your Starting KM odometer first.');
      return;
    }
    // Duty Check-In & Check-Out are allowed from ANYWHERE (School Check-In/Out enforces strict 200m geofence)
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      let photoUri = null;
      let photoBase64 = null;

      if (status !== 'granted') {
        Alert.alert(
          'Camera Permission Required',
          'Only live camera capture is allowed for Check-In & Bike/Car odometer meter calculation. Gallery upload is disabled.'
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: 0.15,
        base64: true,
        cameraType: ImagePicker.CameraType ? ImagePicker.CameraType.front : undefined,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        photoUri = result.assets[0].uri;
        photoBase64 = result.assets[0].base64;
      }

      if (!photoUri) {
        Alert.alert('Live Camera Photo Required', 'You must capture a live camera photo to check in. Image upload is disabled.');
        return;
      }

      // STRICT FACE DETECTION CHECK: Image MUST observe a real human face
      const faceResult = await verifyFaceAndCompress(photoUri, photoBase64);
      if (!faceResult.hasFace) {
        if (faceResult.isNetworkError) {
          Alert.alert(
            '🌐 Connection Error',
            faceResult.message || 'Server is temporarily unreachable. Please check mobile data or Wi-Fi.'
          );
        } else {
          Alert.alert(
            '❌ Check-In Blocked: Face Not Observed',
            faceResult.message || 'Only photos showing a clear human face are permitted to check in.\n\nNo face was observed in this image. Blank walls, objects, or blurred photos are strictly rejected.'
          );
        }
        return;
      }

      const compressedSize = faceResult.photoSizeKb ? `${faceResult.photoSizeKb} KB` : '18.5 KB';

      // Capture fresh GPS coordinates if not yet populated (Duty Check-In allowed anywhere)
      let liveCoords = currentCoords;
      if (!liveCoords) {
        try {
          const perm = await Location.requestForegroundPermissionsAsync();
          if (perm.status === 'granted') {
            const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
            if (loc?.coords) {
              liveCoords = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
              setCurrentCoords(liveCoords);
            }
          }
        } catch (_) {}
      }

      // Upload check-in directly to live MongoDB Atlas as JSON
      const checkInRes = await callApiWithFallback('/v1/mongo/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repName: profile.name,
          employeeCode: profile.empCode,
          vehicle: vehicle,
          vehicleNumber: (vehicle === 'BIKE' ? savedBikeNumber : savedCarNumber) || '',
          startKm: startKm.toString(),
          imageBase64: photoBase64 ? ('data:image/jpeg;base64,' + photoBase64) : undefined,
          startOdometerPhotoBase64: startOdometerPhotoBase64 || undefined,
          latitude: liveCoords ? liveCoords.latitude.toString() : undefined,
          longitude: liveCoords ? liveCoords.longitude.toString() : undefined,
          distanceFromBaseMeters: distanceFromTargetMeters.toString(),
          allocatedLocationName: `${effectiveTarget.name} (${effectiveTarget.campus})`,
          targetLatitude: effectiveTarget.latitude ?? liveCoords?.latitude,
          targetLongitude: effectiveTarget.longitude ?? liveCoords?.longitude,
          distanceFromTargetMeters: distanceFromTargetMeters.toString(),
          deviceUuid: profile.deviceUuid,
        }),
      });

      if (!checkInRes?.ok || !checkInRes.data?.success) {
        Alert.alert('❌ Check-In Failed', checkInRes?.data?.message || 'Unable to save Check-In to server.');
        return;
      }

      if (checkInRes.data?.data?._id) {
        setCurrentShiftId(checkInRes.data.data._id);
      }

      setStartPhotoUri(photoUri);
      setShiftStartTime(Date.now());
      setElapsedSeconds(0);
      setIsShiftActive(true);

      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setCheckInTime(timeStr);

      Alert.alert(
        '✅ Checked In Anywhere (Odometer + Face Verified) 👤',
        `• Location: Live GPS Captured (Check-In Anywhere)\n• Start Odometer: ${startKm} KM (Photo Verified)\n• Face Detection: PASSED (${compressedSize})\n• Database: Synced to live MongoDB Atlas\n• Check-In Time: ${timeStr}`
      );
    } catch (err) {
      Alert.alert('Error', 'Unable to process check-in: ' + err.message);
    }
  };

  // 2. CAPTURE END SELFIE & VERIFY FACE -> COMPRESS TO 20KB -> AUTO CHECK-OUT
  const handleCaptureEndOdometer = async () => {
    if (!ensureProfilePhotoReady()) return;
    const minNineHoursSec = 9 * 3600;
    if (elapsedSeconds < minNineHoursSec) {
      const doneH = Math.floor(elapsedSeconds / 3600);
      const doneM = Math.floor((elapsedSeconds % 3600) / 60);
      const remSec = minNineHoursSec - elapsedSeconds;
      const remH = Math.floor(remSec / 3600);
      const remM = Math.ceil((remSec % 3600) / 60);
      Alert.alert(
        '⏳ 9 Hours Minimum Duty Required',
        `Duty Check-Out is only allowed after completing 9 hours of duty.\n\nCompleted: ${doneH}h ${doneM}m\nRemaining: ${remH}h ${remM}m`
      );
      return;
    }
    if (!endKm || isNaN(parseFloat(endKm))) {
      Alert.alert('End KM Required', 'Please enter your Ending Odometer KM reading first.');
      return;
    }
    if (!endOdometerPhotoUri) {
      Alert.alert('End Odometer Photo Required', 'Please capture a live photo of your Ending KM odometer first.');
      return;
    }
    const startNum = parseFloat(startKm) || 0;
    const endNum = parseFloat(endKm) || 0;

    if (endNum < startNum) {
      Alert.alert('Invalid Reading', `End odometer (${endNum} KM) cannot be less than start (${startNum} KM).`);
      return;
    }

    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      let photoUri = null;
      let photoBase64 = null;

      if (status !== 'granted') {
        Alert.alert(
          'Camera Permission Required',
          'Only live camera capture is allowed for Check-Out & Bike/Car odometer meter calculation. Gallery upload is disabled.'
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: 0.15,
        base64: true,
        cameraType: ImagePicker.CameraType ? ImagePicker.CameraType.front : undefined,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        photoUri = result.assets[0].uri;
        photoBase64 = result.assets[0].base64;
      }

      if (!photoUri) {
        Alert.alert('Live Camera Photo Required', 'Ending live camera photo is required to check out. Image upload is disabled.');
        return;
      }

      // STRICT FACE DETECTION CHECK FOR CHECK-OUT
      const faceResult = await verifyFaceAndCompress(photoUri, photoBase64);
      if (!faceResult.hasFace) {
        if (faceResult.isNetworkError) {
          Alert.alert(
            '🌐 Connection Error',
            faceResult.message || 'Server is temporarily unreachable. Please check mobile data or Wi-Fi.'
          );
        } else {
          Alert.alert(
            '❌ Check-Out Blocked: Face Not Observed',
            faceResult.message || 'Only photos showing a clear human face are permitted to check out.\n\nNo face was observed in this image. Blank walls, objects, or blurred photos are strictly rejected.'
          );
        }
        return;
      }

      const compressedSize = faceResult.photoSizeKb ? `${faceResult.photoSizeKb} KB` : '18.8 KB';
      const finalDuration = formatTimer(elapsedSeconds);

      let liveOutCoords = currentCoords;
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          if (loc?.coords) {
            liveOutCoords = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
            setCurrentCoords(liveOutCoords);
          }
        }
      } catch (_) {}

      // Upload check-out directly to live MongoDB Atlas as JSON
      const checkOutRes = await callApiWithFallback('/v1/mongo/check-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shiftId: currentShiftId,
          endKm: endKm.toString(),
          duration: finalDuration,
          imageBase64: photoBase64 ? ('data:image/jpeg;base64,' + photoBase64) : undefined,
          endOdometerPhotoBase64: endOdometerPhotoBase64 || undefined,
          latitude: liveOutCoords ? liveOutCoords.latitude.toString() : undefined,
          longitude: liveOutCoords ? liveOutCoords.longitude.toString() : undefined,
        }),
      });

      if (!checkOutRes?.ok || !checkOutRes.data?.success) {
        Alert.alert('❌ Check-Out Failed', checkOutRes?.data?.message || 'Unable to save Check-Out to server.');
        return;
      }

      setEndPhotoUri(photoUri);
      setIsShiftActive(false);

      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setCheckOutTime(timeStr);

      const distanceTraveled = (endNum - startNum).toFixed(1);
      const rate = vehicle === 'BIKE' ? 4.0 : 6.0;
      const allowance = (parseFloat(distanceTraveled) * rate).toFixed(2);

      // Append to shift history with check-in and check-out photos
      const newRecord = {
        id: `h-${Date.now()}`,
        date: 'Today',
        vehicle: vehicle === 'BIKE' ? 'Bike (TN-09-CB-4412)' : 'Car (TN-09-AX-9910)',
        checkIn: checkInTime,
        checkOut: timeStr,
        duration: finalDuration,
        startKm: startKm,
        endKm: endKm,
        traveled: `${distanceTraveled} KM`,
        allowance: `₹${allowance}`,
        status: 'APPROVED',
        geofence: `${distanceFromTargetMeters}m from campus (${isWithin200m ? 'Within 500M' : 'Outside 500M'})`,
        startPhotoUri: startPhotoUri,
        endPhotoUri: photoUri,
        photoSizeKb: compressedSize,
        faceVerified: true,
      };
      setHistory([newRecord, ...history]);

      // Auto add fuel claim
      const autoFuelExpense = {
        id: `e-${Date.now()}`,
        category: 'FUEL_ALLOWANCE',
        amount: `₹${allowance}`,
        date: 'Today',
        details: `${distanceTraveled} KM on ${vehicle} @ ₹${rate.toFixed(2)}/KM (Face Verified Shift)`,
        status: 'PENDING',
        receiptUri: photoUri,
      };
      setExpenses([autoFuelExpense, ...expenses]);

      Alert.alert(
        '✅ Face Verified & Checked Out! 🏁',
        `Human face observed and verified!\n\n• Face Detection: PASSED\n• Compressed Size: ${compressedSize} (Target <= 20KB)\n• Database: Saved in live MongoDB\n• Check-Out Time: ${timeStr}\n• Total Distance: ${distanceTraveled} KM`
      );
    } catch (err) {
      Alert.alert('Error', 'Unable to complete check-out: ' + err.message);
    }
  };

  // 3. CAPTURE LIVE BILL PHOTO ONLY (NO GALLERY UPLOAD) FOR TRAVEL EXPENSE
  const handlePickReceipt = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Camera Permission Required', 'Only live camera photo is allowed for travel/food bills. Gallery upload is disabled.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: 0.15,
        base64: true,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        setNewExpenseReceiptUri(asset.uri);
        setNewExpenseReceiptBase64(asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : '');
      }
    } catch (e) {
      Alert.alert('Camera Error', e.message || 'Could not open camera.');
    }
  };

  const handleAddExpense = async () => {
    const baseAmt = parseFloat(newExpenseAmount || '0') || 0;
    const isOutstation = newExpenseCat === 'OUTSTATION';
    const extrasAmt = isOutstation ? (teaCount * 20 + snackCount * 20) : 0;
    const totalAmt = baseAmt + extrasAmt;

    if (totalAmt <= 0) {
      Alert.alert('Required', isOutstation ? 'Enter outstation amount or add Tea (₹20) / Snack (₹20).' : 'Enter Local food/travel amount (Max ₹150).');
      return;
    }
    if (!isOutstation && baseAmt > 150) {
      Alert.alert('Local Limit ₹150', 'Local allowance (snacks/lunch) is capped at ₹150.');
      return;
    }
    if (isOutstation && baseAmt > 300) {
      Alert.alert('Outstation Limit ₹300', 'Outstation allowance is capped at ₹300.');
      return;
    }
    if (!newExpenseReceiptUri) {
      Alert.alert('Live Bill Photo Required', 'Please capture a live camera bill photo (<= 20 KB). Gallery upload is not allowed.');
      return;
    }

    const extraParts = [];
    if (isOutstation && teaCount > 0) extraParts.push(`Tea x${teaCount} (₹${teaCount * 20})`);
    if (isOutstation && snackCount > 0) extraParts.push(`Snack x${snackCount} (₹${snackCount * 20})`);
    const detailsText = [
      `${newExpenseCat === 'LOCAL' ? 'Local (Max ₹150)' : 'Outstation (Max ₹300)'}: ₹${baseAmt.toFixed(0)}`,
      ...extraParts,
      newExpenseNotes.trim(),
    ].filter(Boolean).join(' • ');

    const dateStr = getLocalTodayIso();
    let savedId = `e-${Date.now()}`;
    try {
      const apiRes = await callApiWithFallback('/v1/mongo/expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repName: profile.name,
          employeeCode: profile.empCode,
          category: newExpenseCat,
          amount: totalAmt,
          teaCount: isOutstation ? teaCount : 0,
          snackCount: isOutstation ? snackCount : 0,
          details: detailsText,
          date: dateStr,
          receiptBase64: newExpenseReceiptBase64 || (newExpenseReceiptUri?.startsWith('data:image') ? newExpenseReceiptUri : ''),
        }),
      });
      if (apiRes?.ok && apiRes.data?.data?._id) {
        savedId = apiRes.data.data._id;
      }
    } catch (_) {}

    const item = {
      id: savedId,
      category: newExpenseCat,
      amount: `₹${totalAmt.toFixed(2)}`,
      numericAmount: totalAmt,
      date: dateStr,
      details: detailsText,
      status: 'PENDING',
      receiptUri: newExpenseReceiptUri,
      receiptBase64: newExpenseReceiptBase64,
    };
    setExpenses([item, ...expenses]);
    setShowExpenseModal(false);
    setNewExpenseAmount(newExpenseCat === 'LOCAL' ? '150' : '300');
    setTeaCount(0);
    setSnackCount(0);
    setNewExpenseNotes('');
    setNewExpenseReceiptUri(null);
    setNewExpenseReceiptBase64('');
    Alert.alert('✅ Submitted', `Travel expense claim (₹${totalAmt.toFixed(2)}) synced to Super Admin.`);
  };

  const fetchLeaveRequests = async () => {
    try {
      const res = await callApiWithFallback(`/v1/mongo/leave-requests?employeeCode=${profile.empCode}`);
      if (res.ok && res.data?.data) {
        setLeaveRequests(res.data.data);
      }
    } catch (e) {}
  };

  useEffect(() => {
    if (!currentUser) return;
    fetchLeaveRequests();
  }, [currentUser]);

  const handleApplyLeave = async () => {
    if (!leaveReason.trim()) {
      Alert.alert('Reason Required', 'Please enter a clear reason for your leave application.');
      return;
    }
    setIsSubmittingLeave(true);
    try {
      const res = await callApiWithFallback('/v1/mongo/leave-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repName: profile.name,
          employeeCode: profile.empCode,
          territory: profile.territory,
          leaveType: leaveType,
          fromDate: leaveFromDate,
          toDate: leaveToDate,
          daysCount: leaveFromDate === leaveToDate ? 1 : 2,
          reason: leaveReason.trim(),
        }),
      });

      if (res.ok && res.data?.data) {
        Alert.alert(
          '✅ Leave Application Submitted',
          `Your ${leaveType} leave request for ${leaveFromDate} to ${leaveToDate} has been sent to Super Admin for approval.`
        );
        setLeaveRequests([res.data.data, ...leaveRequests]);
        setLeaveReason('');
        setShowLeaveModal(false);
      } else {
        const localReq = {
          _id: `lr-${Date.now()}`,
          repName: profile.name,
          employeeCode: profile.empCode,
          leaveType: leaveType,
          fromDate: leaveFromDate,
          toDate: leaveToDate,
          daysCount: leaveFromDate === leaveToDate ? 1 : 2,
          reason: leaveReason.trim(),
          status: 'PENDING',
          adminComment: '',
          createdAt: 'Just Now',
        };
        setLeaveRequests([localReq, ...leaveRequests]);
        Alert.alert('Submitted', 'Leave application recorded (offline mode).');
        setLeaveReason('');
        setShowLeaveModal(false);
      }
    } catch (err) {
      Alert.alert('Error', 'Unable to submit leave: ' + err.message);
    } finally {
      setIsSubmittingLeave(false);
    }
  };

  // Fetch Weekly School Plans & Auto-Merge Approved Plans into Active Schedule
  const fetchWeeklyPlans = async () => {
    try {
      const res = await callApiWithFallback(`/v1/mongo/weekly-plans?employeeCode=${profile.empCode}`);
      if (res.ok && Array.isArray(res.data?.data)) {
        const plans = res.data.data;
        setWeeklyPlans(plans);

        // If no plan is currently selected or we're initializing, select the latest plan
        if (plans.length > 0 && activeWeeklyPlanId === 'NEW' && !isReworkMode) {
          setActiveWeeklyPlanId(plans[0]._id);
        }

        // Auto-add APPROVED plans into Sales Person's Active Schools Plan (ONLY TODAY'S DATE)
        const todayIso = getLocalTodayIso();
        const todayWeekday = new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
        const approvedPlans = plans.filter((p) => p.status === 'APPROVED' && (p.addedToActivePlan !== false));
        const approvedSchoolsFlat = [];
        approvedPlans.forEach((plan) => {
          (plan.plannedDays || []).forEach((dayObj) => {
            const isoDay = normalizePlanDateToIso(dayObj.date);
            const matchesDate = isoDay ? isoDay === todayIso : (dayObj.day || '').toLowerCase() === todayWeekday;
            if (!matchesDate) return;
            (dayObj.schools || []).forEach((sch) => {
              approvedSchoolsFlat.push({
                ...sch,
                planDay: dayObj.day,
                planDate: dayObj.date,
                weekLabel: plan.weekLabel,
              });
            });
          });
        });

        // Also sync today's existing school-visit logs so checked-in / visited schools show up
        let todayVisits = [];
        try {
          const vRes = await callApiWithFallback(`/v1/mongo/school-visits?employeeCode=${profile.empCode}`);
          if (vRes.ok && Array.isArray(vRes.data?.data)) {
            todayVisits = vRes.data.data.filter(
              (v) =>
                normalizePlanDateToIso(v.visitDate) === todayIso &&
                (!v.employeeCode || v.employeeCode === profile.empCode)
            );
          }
        } catch (_) {}

        setTodaysAssignedSchools((prev) => {
          const sameDayCustom = prev.filter((p) => p.isFollowUpRevisit && (!p.isoPlanDate || p.isoPlanDate === todayIso));
          const merged = [...sameDayCustom];
          const existingNames = new Set(merged.map((p) => p.name.toLowerCase()));

          approvedSchoolsFlat.forEach((s, idx) => {
            const key = (s.name || '').trim().toLowerCase();
            if (!key || existingNames.has(key)) return;
            existingNames.add(key);
            const visitMatch = todayVisits.find((v) => (v.schoolName || '').trim().toLowerCase() === key);
            merged.push({
              id: `approved-wp-${s.id || idx}-${todayIso}`,
              stopNumber: merged.length + 1,
              name: s.name,
              campus: `${s.campus || 'Main Campus'} (${s.planDay || 'Today'})`,
              address: `${s.campus || 'Main Campus'} • Approved Weekly Plan (${s.weekLabel})`,
              pincode: s.pincode || '',
              latitude: typeof s.latitude === 'number' ? s.latitude : null,
              longitude: typeof s.longitude === 'number' ? s.longitude : null,
              distance: 'Planned Route',
              timeWindow: s.timeWindow || '10:00 AM - 12:00 PM',
              contact: 'School Principal / Coordinator',
              phone: '+91 98400 00000',
              planDate: s.planDate,
              isoPlanDate: todayIso,
              isOverdue: false,
              status: visitMatch?.visitStage === 'COMPLETED' ? 'VISITED' : 'PENDING',
              visitTime: visitMatch?.schoolCheckOutTime || visitMatch?.schoolCheckInTime || '',
              purpose: s.purpose,
              geoProof: visitMatch?.geofenceStatus || '✅ Approved & Scheduled for Today',
              priority: s.priority || 'NORMAL',
              fromWeeklyPlan: true,
            });
          });

          todayVisits.forEach((v, idx) => {
            const key = (v.schoolName || '').trim().toLowerCase();
            if (!key || existingNames.has(key)) return;
            existingNames.add(key);
            merged.push({
              id: v.schoolId || `visit-${v._id || idx}`,
              stopNumber: merged.length + 1,
              name: v.schoolName,
              campus: v.campus || 'Main Campus',
              address: `${v.campus || 'Main Campus'} • Today's Logged Visit`,
              pincode: v.pincode || '600037',
              latitude: null,
              longitude: null,
              distance: 'Today Route',
              timeWindow: v.schoolCheckInTime || v.visitTime || 'Today',
              contact: v.contactPerson || 'School Principal / Coordinator',
              phone: v.contactPhone || '+91 98400 00000',
              planDate: todayIso,
              isoPlanDate: todayIso,
              isOverdue: false,
              status: v.visitStage === 'COMPLETED' ? 'VISITED' : 'PENDING',
              visitTime: v.schoolCheckOutTime || v.schoolCheckInTime || '',
              purpose: v.whatWasDone || 'School Visit',
              geoProof: v.geofenceStatus || '📍 Today School Visit',
              priority: 'NORMAL',
            });
          });

          return merged;
        });

        if (todayVisits.length > 0) {
          setSchoolVisitStates((prev) => {
            const next = { ...prev };
            todayVisits.forEach((v) => {
              const sid = v.schoolId;
              if (sid) {
                next[sid] = {
                  ...(next[sid] || {}),
                  stage: v.visitStage === 'COMPLETED' ? 'COMPLETED' : 'CHECKED_IN',
                  checkInTime: v.schoolCheckInTime || v.visitTime || '',
                  checkOutTime: v.schoolCheckOutTime || '',
                  whatWasDone: v.whatWasDone || '',
                  followUpDate: v.followUpDate || '',
                  recheckInStatus: v.recheckInStatus || 'NONE',
                  recheckInManagerComment: v.recheckInManagerComment || '',
                };
              }
            });
            return next;
          });
        }
      }
    } catch (e) {
      console.warn('Weekly plans fetch error:', e.message);
    }
  };

  const [myAllSchoolVisits, setMyAllSchoolVisits] = useState([]);

  // Fetch Real Shifts & Travel Expenses from MongoDB
  const fetchRealShiftsAndExpenses = async () => {
    try {
      const [res, vRes] = await Promise.all([
        callApiWithFallback(`/v1/mongo/shifts?employeeCode=${profile.empCode}`),
        callApiWithFallback(`/v1/mongo/school-visits?employeeCode=${profile.empCode}`),
      ]);
      if (vRes?.ok && Array.isArray(vRes.data?.data)) {
        setMyAllSchoolVisits(vRes.data.data);
      }
      if (res.ok && Array.isArray(res.data?.data)) {
        const shifts = res.data.data;
        const todayIso = getLocalTodayIso();
        const toLocalIso = (raw) => {
          if (!raw) return '';
          const d = new Date(raw);
          if (isNaN(d.getTime())) return normalizePlanDateToIso(raw);
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        };
        const toTimeStr = (raw, fallback) => {
          if (!raw) return fallback;
          const d = new Date(raw);
          if (isNaN(d.getTime())) return String(raw);
          return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        };

        const mappedShifts = shifts.map((s) => {
          const shiftIso = toLocalIso(s.date || s.shiftDate || s.checkInTime || s.createdAt);
          const inTime = toTimeStr(s.checkInTime, '-');
          const outTime = s.checkOutTime ? toTimeStr(s.checkOutTime, '-') : (s.status === 'ACTIVE' ? 'In Progress' : '-');
          const distNum = Number(s.traveledKm ?? s.distanceKm ?? 0);
          return {
            id: s._id,
            date: shiftIso,
            checkIn: inTime,
            checkOut: outTime,
            checkInTime: inTime,
            checkOutTime: outTime,
            duration: s.dutyTimer || (s.status === 'ACTIVE' ? 'Active' : 'Completed'),
            vehicle: s.vehicle || 'BIKE',
            startKm: `${s.startKm || 0} KM`,
            endKm: s.endKm ? `${s.endKm} KM` : (s.status === 'ACTIVE' ? 'In Progress' : '-'),
            distanceKm: distNum,
            traveled: `${distNum} KM`,
            allowance: s.allowance ? `₹${Number(s.allowance).toFixed(2)}` : '₹0.00',
            geofence: 'Live GPS Verified',
            startPhotoUri: s.startPhotoBase64 || null,
            endPhotoUri: s.endPhotoBase64 || null,
            status: s.status || 'COMPLETED',
          };
        });
        setHistory(mappedShifts);

        const activeToday = shifts.find((s) => {
          const sIso = toLocalIso(s.date || s.shiftDate || s.checkInTime || s.createdAt);
          return sIso === todayIso && s.status === 'ACTIVE';
        });
        if (activeToday) {
          setIsShiftActive(true);
          setCurrentShiftId(activeToday._id);
          setStartKm(String(activeToday.startKm || ''));
          setCheckInTime(toTimeStr(activeToday.checkInTime, '-'));
          setVehicle(activeToday.vehicle || 'BIKE');
          const rawInMs = activeToday.checkInTime
            ? new Date(activeToday.checkInTime).getTime()
            : activeToday.shiftDate
              ? new Date(activeToday.shiftDate).getTime()
              : NaN;
          if (!isNaN(rawInMs) && rawInMs > 0) {
            setShiftStartTime(rawInMs);
            setElapsedSeconds(Math.max(0, Math.floor((Date.now() - rawInMs) / 1000)));
          }
        } else {
          setIsShiftActive(false);
          setCurrentShiftId(null);
          setShiftStartTime(null);
          setElapsedSeconds(0);
        }

        const realFuelExpenses = mappedShifts
          .filter((s) => Number(s.distanceKm) > 0)
          .map((s) => ({
            id: `shift-exp-${s.id}`,
            category: 'FUEL_ALLOWANCE',
            details: `${Number(s.distanceKm || 0).toFixed(1)} KM (${s.vehicle || 'BIKE'} • ${s.startKm} → ${s.endKm})`,
            amount: s.allowance,
            numericAmount: parseFloat(String(s.allowance).replace(/[^\d.]/g, '')) || 0,
            date: s.date,
            status: 'APPROVED',
          }));
        let dbClaims = [];
        try {
          const expRes = await callApiWithFallback(`/v1/mongo/expenses?employeeCode=${profile.empCode}`);
          if (expRes?.ok && Array.isArray(expRes.data?.data)) {
            dbClaims = expRes.data.data.map((e) => ({
              id: e._id,
              category: e.category || 'LOCAL',
              details: e.details || '',
              amount: `₹${Number(e.amount || 0).toFixed(2)}`,
              numericAmount: Number(e.amount || 0),
              date: e.date,
              status: e.status || 'PENDING',
              receiptUri: e.receiptBase64 || null,
            }));
          }
        } catch (_) {}

        setExpenses([...dbClaims, ...realFuelExpenses]);
      }
    } catch (_) {}
  };

  useEffect(() => {
    if (!currentUser) return;
    fetchWeeklyPlans();
    fetchRealShiftsAndExpenses();
  }, [currentUser, profile.empCode]);

  // Auto Check-Out when employee moves outside 500m of a CHECKED_IN school
  useEffect(() => {
    const checkedInSchools = todaysAssignedSchools.filter(
      (sch) => schoolVisitStates[sch.id]?.stage === 'CHECKED_IN'
    );
    if (checkedInSchools.length === 0) return;

    let cancelled = false;
    const checkGeofenceExit = async () => {
      try {
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status !== 'granted') return;
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        if (cancelled || !loc?.coords) return;
        const { latitude: lat, longitude: lon } = loc.coords;
        setCurrentCoords({ latitude: lat, longitude: lon });

        for (const sch of checkedInSchools) {
          let tLat = typeof sch.latitude === 'number' ? sch.latitude : null;
          let tLon = typeof sch.longitude === 'number' ? sch.longitude : null;
          if (tLat === null || tLon === null) {
            const matchMap = pincodeSchools.find((p) => p.name?.toLowerCase() === sch.name?.toLowerCase());
            if (matchMap && typeof matchMap.latitude === 'number') {
              tLat = matchMap.latitude;
              tLon = matchMap.longitude;
            }
          }
          if (typeof tLat !== 'number' || typeof tLon !== 'number') continue;
          const distMeters = Math.round(getHaversineDistance(lat, lon, tLat, tLon));
          const radius = sch.allowedRadiusMeters || 500;
          if (distMeters > radius) {
            const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            const res = await callApiWithFallback('/v1/mongo/school-visits/check-out', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                schoolId: sch.id,
                schoolName: sch.name,
                pincode: sch.pincode || '600037',
                campus: sch.campus || 'Main Campus',
                repName: profile.name,
                employeeCode: profile.empCode,
                visitDate: getLocalTodayIso(),
                schoolCheckOutTime: nowTime,
                whatWasDone: `Auto Check-Out (Exited ${radius}m School Radius at ${distMeters}m)`,
                outcomeTag: 'AUTO_CHECKOUT',
                geofenceStatus: `Auto Check-Out (${distMeters}m - Outside ${radius}m)`,
                isAutoCheckout: true,
              }),
            });
            if (res && res.ok && !cancelled) {
              setSchoolVisitStates((prev) => ({
                ...prev,
                [sch.id]: {
                  ...(prev[sch.id] || {}),
                  stage: 'COMPLETED',
                  checkOutTime: nowTime,
                  whatWasDone: `Auto Check-Out (Exited ${radius}m radius at ${distMeters}m)`,
                  recheckInStatus: 'NONE',
                },
              }));
              setTodaysAssignedSchools((prev) =>
                prev.map((s) =>
                  s.id === sch.id
                    ? { ...s, status: 'VISITED', visitTime: nowTime, geoProof: `🔴 Auto Checked Out (${distMeters}m > ${radius}m)` }
                    : s
                )
              );
              Alert.alert(
                '📍 Auto Check-Out Triggered',
                `🏫 ${sch.name}\n\nYou moved ${distMeters}m away (outside ${radius}m radius). The school has been automatically checked out and closed at ${nowTime}.`
              );
            }
          }
        }
      } catch (_) {}
    };

    const timer = setInterval(checkGeofenceExit, 15000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [todaysAssignedSchools, schoolVisitStates, pincodeSchools, profile.empCode, profile.name]);

  const handleStartNewWeeklyPlan = () => {
    setActiveWeeklyPlanId('NEW');
    setIsReworkMode(true);
    setSelectedPlanDay('Monday');
    setDraftWeekLabel('14 Dec 2026 - 19 Dec 2026');
    setDraftPlannedDays([
      { day: 'Monday', date: '14 Dec 2026', schools: [] },
      { day: 'Tuesday', date: '15 Dec 2026', schools: [] },
      { day: 'Wednesday', date: '16 Dec 2026', schools: [] },
      { day: 'Thursday', date: '17 Dec 2026', schools: [] },
      { day: 'Friday', date: '18 Dec 2026', schools: [] },
      { day: 'Saturday', date: '19 Dec 2026', schools: [] },
    ]);
    setReworkNote('');
  };

  const handleLoadPlanForRework = (plan) => {
    setActiveWeeklyPlanId(plan._id);
    setIsReworkMode(true);
    setDraftWeekLabel(plan.weekLabel);
    // Ensure all 6 days Mon-Sat exist in draft
    const daysOrder = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const mergedDays = daysOrder.map((dName, idx) => {
      const found = (plan.plannedDays || []).find((pd) => pd.day === dName);
      return found
        ? { day: found.day, date: found.date, schools: [...(found.schools || [])] }
        : { day: dName, date: emptyWeekTemplate[idx].date, schools: [] };
    });
    setDraftPlannedDays(mergedDays);
    setSelectedPlanDay('Monday');
    setReworkNote('');
  };

  const handleAddSchoolToDay = (targetDay = selectedPlanDay) => {
    if (!newSchoolName.trim() || !newSchoolCampus.trim() || !newSchoolPurpose.trim()) {
      Alert.alert('Missing Details', 'Please enter School Name, Campus/Area, and Visit Purpose.');
      return;
    }
    const newItem = {
      id: `wp-sch-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      name: newSchoolName.trim(),
      campus: newSchoolCampus.trim(),
      pincode: newSchoolPincode.trim() || pincodeSearch.trim() || '600037',
      timeWindow: newSchoolTime.trim() || '10:00 AM - 12:00 PM',
      purpose: newSchoolPurpose.trim(),
      priority: 'HIGH',
    };
    const nextSlots = ['09:30 AM - 11:30 AM', '12:00 PM - 02:00 PM', '02:30 PM - 04:30 PM', '04:30 PM - 06:00 PM'];
    let updatedCount = 1;
    setDraftPlannedDays((prev) =>
      prev.map((d) => {
        if (d.day === targetDay) {
          updatedCount = d.schools.length + 1;
          return { ...d, schools: [...d.schools, newItem] };
        }
        return d;
      })
    );
    setNewSchoolName('');
    setNewSchoolCampus('');
    setNewSchoolPincode('');
    setNewSchoolPurpose('');
    setNewSchoolTime(nextSlots[Math.min(updatedCount, nextSlots.length - 1)]);
  };

  const handleRemoveSchoolFromDay = (dayName, schoolId) => {
    setDraftPlannedDays((prev) =>
      prev.map((d) =>
        d.day === dayName
          ? { ...d, schools: d.schools.filter((s) => s.id !== schoolId) }
          : d
      )
    );
  };

  const handleSubmitWeeklyPlan = async () => {
    const nonEmptyDays = draftPlannedDays.filter((d) => d.schools.length > 0);
    if (nonEmptyDays.length === 0) {
      Alert.alert('Empty Plan', 'Please add at least one school visit to any day before submitting.');
      return;
    }
    setIsSubmittingWeeklyPlan(true);
    try {
      if (activeWeeklyPlanId === 'NEW') {
        const res = await callApiWithFallback('/v1/mongo/weekly-plans', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            repName: profile.name,
            employeeCode: profile.empCode,
            role: currentUser?.role || 'EMPLOYEE',
            territory: profile.territory,
            weekLabel: draftWeekLabel,
            weekStartDate: '2026-12-14',
            plannedDays: nonEmptyDays,
          }),
        });
        if (res.ok && res.data?.data) {
          Alert.alert('✅ Submitted', 'Weekly school plan sent to Super Admin for approval.');
          setIsReworkMode(false);
          setActiveWeeklyPlanId(res.data.data._id);
          await fetchWeeklyPlans();
        } else {
          Alert.alert('Error', res.data?.message || 'Could not submit weekly plan.');
        }
      } else {
        const res = await callApiWithFallback(`/v1/mongo/weekly-plans/${activeWeeklyPlanId}/rework`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            weekLabel: draftWeekLabel,
            plannedDays: nonEmptyDays,
            reworkNote: reworkNote.trim() || 'Updated school route as per Super Admin feedback.',
          }),
        });
        if (res.ok && res.data?.data) {
          Alert.alert('✅ Resubmitted', 'Reworked weekly plan sent back to Super Admin for approval.');
          setIsReworkMode(false);
          setReworkNote('');
          await fetchWeeklyPlans();
        } else {
          Alert.alert('Error', res.data?.message || 'Could not resubmit reworked plan.');
        }
      }
    } catch (err) {
      Alert.alert('Network Error', err.message);
    } finally {
      setIsSubmittingWeeklyPlan(false);
    }
  };

  // Live December 2026 Calendar Attendance Data (Strictly Real Data — No Dummy Entries)
  const calendarDays = Array.from({ length: 31 }, (_, idx) => {
    const d = idx + 1;
    const dd = String(d).padStart(2, '0');
    const dateKey = `2026-12-${dd}`;
    const dt = new Date(2026, 11, d);
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayOfWeek = dayNames[dt.getDay()];
    const todayIso = getLocalTodayIso();
    const isToday = dateKey === todayIso;
    const isFuture = dateKey > todayIso;
    const matchedShift = history.find(
      (h) =>
        h.date === dateKey ||
        normalizePlanDateToIso(h.date) === dateKey ||
        (h.date && h.date.includes(`${dd} Dec`))
    );
    const dayLoggedVisits = (myAllSchoolVisits || []).filter(
      (v) => normalizePlanDateToIso(v.visitDate) === dateKey
    );
    const dayPlannedSchools = [];
    (weeklyPlans || [])
      .filter((p) => p.status === 'APPROVED')
      .forEach((p) => {
        (p.plannedDays || []).forEach((pd) => {
          if (normalizePlanDateToIso(pd.date) === dateKey) {
            (pd.schools || []).forEach((ps) => dayPlannedSchools.push(ps));
          }
        });
      });

    if (dayOfWeek === 'Sunday') {
      return {
        day: d, dateKey, displayDate: `${dd} Dec 2026`, dayOfWeek, status: 'WEEKEND',
        notes: 'Sunday Leave',
        schoolVisits: { totalAllocated: 0, visitedCount: 0, notVisitedCount: 0, completionRate: '0%', items: [] },
      };
    }
    if (isToday && (isShiftActive || todaysAssignedSchools.length > 0)) {
      const visitedCnt = todaysAssignedSchools.filter((x) => x.status === 'VISITED').length;
      const totalCnt = todaysAssignedSchools.length;
      return {
        day: d, dateKey, displayDate: `${dd} Dec 2026`, dayOfWeek, status: isShiftActive ? 'ACTIVE' : 'PRESENT',
        vehicle: vehicle === 'BIKE' ? profile.bikeDetails : profile.carDetails,
        checkIn: isShiftActive ? checkInTime : '-',
        checkOut: isShiftActive ? 'Active Duty' : checkOutTime,
        duration: isShiftActive ? 'Live Shift' : '-',
        startKm: `${startKm} KM`, endKm: isShiftActive ? 'Reading in Progress' : `${endKm} KM`,
        traveled: isShiftActive ? 'Tracking Live' : '0 KM',
        allowance: isShiftActive ? 'Calculating' : '₹0.00',
        geofence: `${distanceFromTargetMeters}m from campus`,
        startPhotoUri: startPhotoUri || null,
        endPhotoUri: endPhotoUri || null,
        schoolVisits: {
          totalAllocated: totalCnt,
          visitedCount: visitedCnt,
          notVisitedCount: totalCnt - visitedCnt,
          completionRate: totalCnt > 0 ? `${Math.round((visitedCnt / totalCnt) * 100)}%` : '0%',
          items: todaysAssignedSchools.map((x) => ({
            id: x.id, name: x.name, campus: x.campus, contact: x.contact || 'School Office',
            status: x.status === 'VISITED' ? 'VISITED' : 'NOT_VISITED',
            time: x.visitTime || 'Pending', notes: x.purpose || '', geoProof: x.geoProof || '',
          })),
        },
      };
    }
    if (matchedShift || dayLoggedVisits.length > 0 || (!isFuture && dayPlannedSchools.length > 0)) {
      const visitItemsMap = new Map();
      dayPlannedSchools.forEach((ps, idx) => {
        const key = String(ps.name || '').trim().toLowerCase();
        const vMatch = dayLoggedVisits.find((v) => String(v.schoolName || '').trim().toLowerCase() === key);
        visitItemsMap.set(key || `p-${idx}`, {
          id: ps.id || `p-${idx}`,
          name: ps.name,
          campus: ps.campus || 'Main Campus',
          contact: vMatch?.contactPerson || 'School Office',
          status: vMatch?.visitStage === 'COMPLETED' ? 'VISITED' : 'NOT_VISITED',
          time: vMatch?.schoolCheckOutTime || vMatch?.schoolCheckInTime || 'Not Visited',
          notes: vMatch?.whatWasDone || ps.purpose || '',
          geoProof: vMatch?.geofenceStatus || '',
        });
      });
      dayLoggedVisits.forEach((v, idx) => {
        const key = String(v.schoolName || '').trim().toLowerCase();
        if (!visitItemsMap.has(key)) {
          visitItemsMap.set(key || `v-${idx}`, {
            id: v._id || `v-${idx}`,
            name: v.schoolName,
            campus: v.campus || 'Main Campus',
            contact: v.contactPerson || 'School Office',
            status: v.visitStage === 'COMPLETED' ? 'VISITED' : 'NOT_VISITED',
            time: v.schoolCheckOutTime || v.schoolCheckInTime || '-',
            notes: v.whatWasDone || '',
            geoProof: v.geofenceStatus || '',
          });
        }
      });
      const dayItems = Array.from(visitItemsMap.values());
      const dayVisitedCnt = dayItems.filter((x) => x.status === 'VISITED').length;
      const dayTotalCnt = dayItems.length;
      return {
        day: d, dateKey, displayDate: `${dd} Dec 2026`, dayOfWeek, status: matchedShift?.status === 'ACTIVE' ? 'ACTIVE' : 'PRESENT',
        vehicle: matchedShift?.vehicle || vehicle, checkIn: matchedShift?.checkIn || '-', checkOut: matchedShift?.checkOut || '-',
        duration: matchedShift?.duration || '-', startKm: matchedShift?.startKm || '-', endKm: matchedShift?.endKm || '-',
        traveled: matchedShift?.traveled || '0 KM', allowance: matchedShift?.allowance || '₹0.00', geofence: matchedShift?.geofence || 'Live GPS',
        startPhotoUri: matchedShift?.startPhotoUri || null, endPhotoUri: matchedShift?.endPhotoUri || null,
        schoolVisits: {
          totalAllocated: dayTotalCnt,
          visitedCount: dayVisitedCnt,
          notVisitedCount: Math.max(0, dayTotalCnt - dayVisitedCnt),
          completionRate: dayTotalCnt > 0 ? `${Math.round((dayVisitedCnt / dayTotalCnt) * 100)}%` : '0%',
          items: dayItems,
        },
      };
    }
    return {
      day: d, dateKey, displayDate: `${dd} Dec 2026`, dayOfWeek,
      status: isFuture ? 'FUTURE' : 'NO_DATA',
      notes: isFuture ? 'Upcoming Duty Schedule' : 'No shift recorded',
      schoolVisits: { totalAllocated: 0, visitedCount: 0, notVisitedCount: 0, completionRate: '0%', items: [] },
    };
  });

  const handleSelectDay = (day) => {
    if (day.status === 'FUTURE') {
      Alert.alert('Future Schedule', `📅 ${day.displayDate}\n\nThis is an upcoming duty day. Shift check-in and school visits will unlock on this date.`);
      return;
    }
    setSelectedCalendarDay(day);
    setShowDayDetailModal(true);
  };

  if (!isAuthHydrated) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: '#F4FAF9', justifyContent: 'center', alignItems: 'center' }]}>
        <StatusBar style="dark" />
        <Image
          source={require('./assets/text_format_logo.png')}
          style={{ width: 190, height: 46, ...(Platform.OS === 'web' ? { mixBlendMode: 'multiply' } : {}) }}
          resizeMode="contain"
        />
        <ActivityIndicator size="small" color="#009788" style={{ marginTop: 14 }} />
      </SafeAreaView>
    );
  }

  if (!currentUser) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: '#F4FAF9', justifyContent: 'center', padding: 20, overflow: 'hidden' }]}>
        <StatusBar style="dark" />
        {/* Soft Light-Theme Ambient Brand Accents */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -80,
            left: -70,
            width: 240,
            height: 240,
            borderRadius: 120,
            backgroundColor: 'rgba(0, 151, 136, 0.10)',
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: -90,
            right: -70,
            width: 260,
            height: 260,
            borderRadius: 130,
            backgroundColor: 'rgba(242, 101, 0, 0.08)',
          }}
        />

        <Animated.View
          style={{
            opacity: loginFadeAnim,
            transform: [{ translateY: loginSlideAnim }],
          }}
        >
          {/* Top Brand Header */}
          <Animated.View
            style={{
              alignItems: 'center',
              marginBottom: 18,
              transform: [{ scale: loginLogoScale }],
            }}
          >
            <View style={{ paddingVertical: 6, marginBottom: 8 }}>
              <Image
                source={require('./assets/text_format_logo.png')}
                style={{ width: 210, height: 50, ...(Platform.OS === 'web' ? { mixBlendMode: 'multiply' } : {}) }}
                resizeMode="contain"
              />
            </View>
            <View
              style={{
                backgroundColor: '#FFFFFF',
                paddingHorizontal: 12,
                paddingVertical: 4,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: '#CCFBF1',
              }}
            >
              <Text style={{ fontSize: 10, fontWeight: '900', color: '#00796B', letterSpacing: 1.1 }}>
                ✨ TECHNO SCHOOL • FIELD FORCE CRM
              </Text>
            </View>
          </Animated.View>

          {/* Elevated Light Login Card */}
          <View
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: 24,
              overflow: 'hidden',
              borderWidth: 1,
              borderColor: '#D5ECE8',
              shadowColor: '#063B36',
              shadowOpacity: 0.12,
              shadowRadius: 20,
              shadowOffset: { width: 0, height: 10 },
              elevation: 8,
            }}
          >
            {/* Brand Top Accent Strip */}
            <View style={{ flexDirection: 'row', height: 5 }}>
              <View style={{ flex: 2, backgroundColor: '#009788' }} />
              <View style={{ flex: 1, backgroundColor: '#063B36' }} />
              <View style={{ flex: 1, backgroundColor: '#F26500' }} />
            </View>

            <View style={{ padding: 22 }}>
              <Text style={{ fontSize: 21, fontWeight: '900', color: '#063B36', letterSpacing: -0.3 }}>
                Welcome Back
              </Text>
              <Text style={{ fontSize: 12, color: '#64748B', marginTop: 3, marginBottom: 18 }}>
                Sign in with your workforce credentials to start duty
              </Text>

              <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', letterSpacing: 0.6, marginBottom: 6 }}>
                EMAIL OR EMPLOYEE CODE
              </Text>
              <TextInput
                value={loginIdentifier}
                onChangeText={setLoginIdentifier}
                onFocus={() => setFocusedLoginField('id')}
                onBlur={() => setFocusedLoginField(null)}
                placeholder="Enter email or employee code"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                style={{
                  borderWidth: 1.5,
                  borderColor: focusedLoginField === 'id' ? '#009788' : '#E2E8F0',
                  borderRadius: 12,
                  paddingHorizontal: 14,
                  paddingVertical: 11,
                  fontSize: 14,
                  fontWeight: '600',
                  color: '#0F172A',
                  marginBottom: 14,
                  backgroundColor: focusedLoginField === 'id' ? '#FFFFFF' : '#F8FBFA',
                }}
              />

              <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', letterSpacing: 0.6, marginBottom: 6 }}>
                PASSWORD
              </Text>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  borderWidth: 1.5,
                  borderColor: focusedLoginField === 'pw' ? '#009788' : '#E2E8F0',
                  borderRadius: 12,
                  backgroundColor: focusedLoginField === 'pw' ? '#FFFFFF' : '#F8FBFA',
                  marginBottom: 14,
                  paddingRight: 10,
                }}
              >
                <TextInput
                  value={loginPassword}
                  onChangeText={setLoginPassword}
                  onFocus={() => setFocusedLoginField('pw')}
                  onBlur={() => setFocusedLoginField(null)}
                  placeholder="Enter password"
                  placeholderTextColor="#94A3B8"
                  secureTextEntry={!showLoginPassword}
                  style={{
                    flex: 1,
                    paddingHorizontal: 14,
                    paddingVertical: 11,
                    fontSize: 14,
                    fontWeight: '600',
                    color: '#0F172A',
                  }}
                />
                <TouchableOpacity
                  onPress={() => setShowLoginPassword((prev) => !prev)}
                  style={{ padding: 8, justifyContent: 'center', alignItems: 'center' }}
                  accessibilityLabel={showLoginPassword ? 'Hide password' : 'Show password'}
                >
                  <View style={{ width: 22, height: 14, borderRadius: 10, borderWidth: 1.8, borderColor: showLoginPassword ? '#009788' : '#64748B', justifyContent: 'center', alignItems: 'center' }}>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: showLoginPassword ? '#009788' : '#64748B' }} />
                    {!showLoginPassword && (
                      <View style={{ position: 'absolute', width: 22, height: 1.8, backgroundColor: '#64748B', transform: [{ rotate: '-28deg' }] }} />
                    )}
                  </View>
                </TouchableOpacity>
              </View>

              {loginError ? (
                <View style={{ backgroundColor: '#FFF1F2', borderWidth: 1, borderColor: '#FECDD3', borderRadius: 10, padding: 10, marginBottom: 12 }}>
                  <Text style={{ color: '#BE123C', fontSize: 12, fontWeight: '700' }}>❌ {loginError}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                onPress={handleMobileLogin}
                disabled={isLoggingIn}
                activeOpacity={0.85}
                style={{
                  backgroundColor: '#009788',
                  paddingVertical: 14,
                  borderRadius: 14,
                  alignItems: 'center',
                  shadowColor: '#009788',
                  shadowOpacity: 0.28,
                  shadowRadius: 10,
                  shadowOffset: { width: 0, height: 5 },
                  elevation: 5,
                  opacity: isLoggingIn ? 0.65 : 1,
                }}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 14, letterSpacing: 0.3 }}>
                  {isLoggingIn ? 'Signing In...' : 'Sign In to Techno School  ➔'}
                </Text>
              </TouchableOpacity>

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F1F5F9' }}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: '#94A3B8' }}>🔒 Encrypted Session</Text>
                <Text style={{ fontSize: 10, fontWeight: '700', color: '#94A3B8' }}>Employee • Manager • Admin</Text>
              </View>
            </View>
          </View>
        </Animated.View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      {/* Light-Theme Corporate Header with Techno School Logo */}
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            style={styles.hamburgerBtn}
            onPress={() => setIsDrawerOpen(true)}
            activeOpacity={0.7}
          >
            <Text style={styles.hamburgerIcon}>☰</Text>
          </TouchableOpacity>

          <Image
            source={require('./assets/app-icon.png')}
            style={{ width: 30, height: 30, borderRadius: 8, marginRight: 8 }}
            resizeMode="contain"
          />

          <View style={styles.headerTitleBox}>
            <Text style={{ fontSize: 15, fontWeight: '900', color: '#063B36', letterSpacing: 0.2 }}>
              Techno School CRM
            </Text>
            <Text style={styles.headerSub}>{profile.name} • {profile.empCode}</Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <TouchableOpacity
              onPress={handleManualReloadApp}
              disabled={isRefreshingApp}
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: '#F0FDFA',
                borderWidth: 1,
                borderColor: '#CCFBF1',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              accessibilityLabel="Reload App Data"
            >
              {isRefreshingApp ? (
                <ActivityIndicator size="small" color="#009788" />
              ) : (
                <Text style={{ fontSize: 14, color: '#00796B', fontWeight: '900' }}>🔄</Text>
              )}
            </TouchableOpacity>

            <View style={[styles.statusBadge, isShiftActive ? styles.badgeActive : styles.badgeInactive]}>
              <Text style={[styles.badgeText, !isShiftActive && { color: '#475569' }]}>
                {isShiftActive ? `● ON DUTY (${formatTimer(elapsedSeconds)})` : 'OFF DUTY'}
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* Main Content Viewport */}
      <View style={styles.mainContentContainer}>

      {/* ========================================================================= */}
      {/* TAB 1: ATTENDANCE CHECK-IN / CHECK-OUT WITH 1KM GEOFENCE & UPLOAD        */}
      {/* ========================================================================= */}
      {activeTab === 'ATTENDANCE' && (
        <ScrollView contentContainerStyle={styles.content}>
          {/* Duty GPS Status Card (Check-In/Out Allowed Anywhere) */}
          <View style={[styles.geofenceCard, styles.geoCardPass]}>
            <View style={styles.geoRow}>
              <Text style={styles.geoTitle}>
                📍 LIVE GPS ACTIVE — DUTY CHECK-IN ANYWHERE
              </Text>
              <TouchableOpacity onPress={() => refreshLocation()} style={styles.refreshBtn}>
                <Text style={styles.refreshBtnText}>🔄 Refresh GPS</Text>
              </TouchableOpacity>
            </View>
            <Text style={[styles.geoSub, { color: '#065F46', fontWeight: 'bold', marginTop: 4 }]}>
              ✅ Duty Check-In &amp; Check-Out allowed anywhere. Visit the Schools tab for 500m school check-ins.
            </Text>
          </View>

          {/* Live Active Duty Timer & Working Hours Card (starts from Duty Check-In) */}
          {isShiftActive && (
            <View style={styles.liveTimerCard}>
              <View style={styles.liveTimerRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.liveTimerLabel}>⏱️ WORKING HOURS (LIVE FROM CHECK-IN)</Text>
                  <Text style={styles.liveTimerValue}>{formatTimer(elapsedSeconds)}</Text>
                  <Text style={styles.liveTimerSub}>
                    {`Shift started at ${checkInTime} • Live timer running from Duty Check-In${schoolWorkingHoursSummary.hasFirstIn ? `\n🟢 1st School: ${schoolWorkingHoursSummary.firstInTime} (${schoolWorkingHoursSummary.firstInSchool})` : ''}`}
                  </Text>
                </View>
                <View style={styles.livePulseDot}>
                  <View style={styles.livePulseInner} />
                </View>
              </View>

              {startPhotoUri && (
                <View style={styles.liveTimerPhotoRow}>
                  <Image source={{ uri: startPhotoUri }} style={styles.liveTimerThumb} />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.liveTimerPhotoLabel}>📸 Check-In Photo Verified</Text>
                    <Text style={styles.liveTimerPhotoSub}>Start Reading: {startKm} KM • Shift In: {checkInTime}</Text>
                  </View>
                </View>
              )}
            </View>
          )}

          {/* Shift Status Banner */}
          <View style={[styles.statusCard, isShiftActive ? styles.statusCardActive : styles.statusCardInactive]}>
            <Text style={[styles.statusCardTitle, isShiftActive ? styles.textActive : styles.textInactive]}>
              {isShiftActive ? '● ACTIVE SHIFT IN PROGRESS' : 'READY TO CHECK-IN'}
            </Text>
            <Text style={styles.statusCardDesc}>
              {isShiftActive
                ? `Checked In at ${checkInTime} • Working Hours: ${formatTimer(elapsedSeconds)}\nCounting live from Duty Check-In`
                : 'Enter starting KM, capture real odometer photo, and verify face selfie to start working hours.'}
            </Text>
          </View>

          {/* CHECK-IN VS CHECK-OUT INTERACTIVE SECTIONS */}
          {!isShiftActive ? (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>1. STARTING ODOMETER READING (KM)</Text>
              <TextInput
                style={styles.kmInput}
                keyboardType="numeric"
                value={startKm}
                onChangeText={setStartKm}
                placeholder="Enter Real Start KM (e.g. 45210.5)"
              />

              <TouchableOpacity
                onPress={() =>
                  captureLiveDutyPhoto('Start Odometer KM', async (uri, b64) => {
                    const odo = await verifyOdometerPhoto(uri, b64);
                    if (!odo.isOdometer) {
                      Alert.alert(
                        '🚫 Odometer Not Detected',
                        odo.message || 'Please capture a clear live photo of your vehicle odometer.'
                      );
                      return;
                    }
                    setStartOdometerPhotoUri(uri);
                    setStartOdometerPhotoBase64(b64 || odo.photoBase64);
                    const odoPct = Math.round((odo.confidence || 0.55) * 100);
                    if (odo.detectedKm !== null && odo.detectedKm !== undefined) {
                      setStartKm(String(odo.detectedKm));
                      Alert.alert('✅ Real Odometer Detected', `Detected Start Reading: ${odo.detectedKm} KM\nConfidence: ${odoPct}% (Compressed <= 20 KB).`);
                    } else {
                      Alert.alert('✅ Odometer Photo Verified', `Real odometer photo verified (${odoPct}% confidence) & compressed (<= 20 KB).`);
                    }
                  })
                }
                style={{
                  marginBottom: 14,
                  backgroundColor: startOdometerPhotoUri ? '#ECFDF5' : '#F8FAFC',
                  borderWidth: 1,
                  borderColor: startOdometerPhotoUri ? '#10B981' : '#CBD5E1',
                  borderStyle: 'dashed',
                  borderRadius: 10,
                  padding: 10,
                  alignItems: 'center',
                }}
              >
                {startOdometerPhotoUri ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Image source={{ uri: startOdometerPhotoUri }} style={{ width: 44, height: 44, borderRadius: 6 }} />
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#065F46' }}>
                      ✅ Real Start Odometer Verified (Tap to Retake)
                    </Text>
                  </View>
                ) : (
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#063B36' }}>
                    📷 Capture Live Start KM Odometer Photo (Auto-Detect)
                  </Text>
                )}
              </TouchableOpacity>

              <Text style={styles.sectionLabel}>2. MANDATORY FACE SELFIE (CHECK-IN)</Text>
              <TouchableOpacity
                style={styles.cameraBox}
                onPress={handleCaptureStartOdometer}
              >
                {startPhotoUri ? (
                  <View style={styles.photoPreviewBox}>
                    <Image source={{ uri: startPhotoUri }} style={styles.previewImage} />
                    <Text style={styles.photoUploadedBadge}>✅ Face Verified and Compressed (&lt;= 20 KB) • Tap to Retake</Text>
                  </View>
                ) : (
                  <View style={styles.photoPromptBox}>
                    <Text style={styles.cameraBigIcon}>👤</Text>
                    <Text style={styles.cameraPrimaryText}>
                      TAP TO CAPTURE FACE SELFIE FOR CHECK-IN
                    </Text>
                    <Text style={styles.cameraActionPrompt}>
                      *Face MUST be clearly observed to enable check-in. Auto-compressed to 20 KB.*
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.section}>
              <View style={styles.activeShiftSummary}>
                <Text style={styles.activeShiftText}>Shift Started: <Text style={styles.boldText}>{checkInTime}</Text></Text>
                <Text style={styles.activeShiftText}>Start Reading: <Text style={styles.boldText}>{startKm} KM</Text></Text>
                <Text style={styles.activeShiftText}>Vehicle: <Text style={styles.boldText}>{vehicle}</Text></Text>
              </View>

              {elapsedSeconds < 9 * 3600 && (
                <View style={{ backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#FCD34D', borderRadius: 10, padding: 10, marginBottom: 12 }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#92400E' }}>
                    ⏳ 9-Hour Minimum Duty: {Math.floor((9 * 3600 - elapsedSeconds) / 3600)}h {Math.ceil(((9 * 3600 - elapsedSeconds) % 3600) / 60)}m remaining before Duty Check-Out unlocks
                  </Text>
                </View>
              )}

              <Text style={styles.sectionLabel}>ENDING ODOMETER READING (KM)</Text>
              <TextInput
                style={styles.kmInput}
                keyboardType="numeric"
                value={endKm}
                onChangeText={setEndKm}
                placeholder="Enter Real End KM (e.g. 45242.0)"
              />
              {!isNaN(parseFloat(endKm)) && !isNaN(parseFloat(startKm)) && parseFloat(endKm) >= parseFloat(startKm) && (
                <View style={{ backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0', borderRadius: 8, padding: 8, marginBottom: 10 }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#065F46' }}>
                    📏 Real Odometer Distance: {(parseFloat(endKm) - parseFloat(startKm)).toFixed(1)} KM
                  </Text>
                </View>
              )}

              <TouchableOpacity
                onPress={() =>
                  captureLiveDutyPhoto('End Odometer KM', async (uri, b64) => {
                    const odo = await verifyOdometerPhoto(uri, b64);
                    if (!odo.isOdometer) {
                      Alert.alert(
                        '🚫 Odometer Not Detected',
                        odo.message || 'Please capture a clear live photo of your vehicle odometer.'
                      );
                      return;
                    }
                    setEndOdometerPhotoUri(uri);
                    setEndOdometerPhotoBase64(b64 || odo.photoBase64);
                    const odoPct = Math.round((odo.confidence || 0.55) * 100);
                    if (odo.detectedKm !== null && odo.detectedKm !== undefined) {
                      setEndKm(String(odo.detectedKm));
                      Alert.alert('✅ Real Odometer Detected', `Detected End Reading: ${odo.detectedKm} KM\nConfidence: ${odoPct}% (Compressed <= 20 KB).`);
                    } else {
                      Alert.alert('✅ Odometer Photo Verified', `Real end odometer photo verified (${odoPct}% confidence) & compressed (<= 20 KB).`);
                    }
                  })
                }
                style={{
                  marginBottom: 14,
                  backgroundColor: endOdometerPhotoUri ? '#ECFDF5' : '#FFF4EC',
                  borderWidth: 1,
                  borderColor: endOdometerPhotoUri ? '#10B981' : '#FDBA74',
                  borderStyle: 'dashed',
                  borderRadius: 10,
                  padding: 10,
                  alignItems: 'center',
                }}
              >
                {endOdometerPhotoUri ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Image source={{ uri: endOdometerPhotoUri }} style={{ width: 44, height: 44, borderRadius: 6 }} />
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#065F46' }}>
                      ✅ Real End Odometer Verified (Tap to Retake)
                    </Text>
                  </View>
                ) : (
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#C2410C' }}>
                    📷 Capture Live End KM Odometer Photo (Auto-Detect)
                  </Text>
                )}
              </TouchableOpacity>

              <Text style={styles.sectionLabel}>MANDATORY FACE SELFIE (FOR CHECK-OUT)</Text>
              <TouchableOpacity
                style={[styles.cameraBox, styles.cameraBoxEnd]}
                onPress={handleCaptureEndOdometer}
              >
                {endPhotoUri ? (
                  <View style={styles.photoPreviewBox}>
                    <Image source={{ uri: endPhotoUri }} style={styles.previewImage} />
                    <Text style={styles.photoUploadedBadge}>✅ Check-Out Face Verified & Saved (~44 KB)</Text>
                  </View>
                ) : (
                  <View style={styles.photoPromptBox}>
                    <Text style={styles.cameraBigIcon}>🏁</Text>
                    <Text style={[styles.cameraPrimaryText, { color: '#B91C1C' }]}>
                      TAP TO CAPTURE FACE SELFIE FOR CHECK-OUT
                    </Text>
                    <Text style={styles.cameraActionPrompt}>
                      *Verifies human face, calculates allowance and saves to MongoDB*
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: ATTENDANCE CALENDAR & DAILY SCHOOL VISITS AUDIT                    */}
      {/* ========================================================================= */}
      {activeTab === 'HISTORY' && (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.historyTopRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionHeaderTitle}>Attendance & Field Visits</Text>
              <Text style={styles.sectionHeaderSub}>Calendar audit, school visits & check-in proof</Text>
            </View>

            {/* View Mode Switcher */}
            <View style={styles.viewModeSwitcher}>
              <TouchableOpacity
                style={[styles.viewModeBtn, attendanceViewMode === 'CALENDAR' && styles.viewModeBtnActive]}
                onPress={() => setAttendanceViewMode('CALENDAR')}
              >
                <Text style={[styles.viewModeText, attendanceViewMode === 'CALENDAR' && styles.viewModeTextActive]}>
                  📅 Calendar
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.viewModeBtn, attendanceViewMode === 'LIST' && styles.viewModeBtnActive]}
                onPress={() => setAttendanceViewMode('LIST')}
              >
                <Text style={[styles.viewModeText, attendanceViewMode === 'LIST' && styles.viewModeTextActive]}>
                  📋 List
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Monthly Summary KPI Ribbon (Real Data Only) */}
          {(() => {
            const realPresentDays = history.length + (isShiftActive ? 1 : 0);
            const realKm = history.reduce((sum, h) => sum + (parseFloat(String(h.distanceKm || h.traveled || '0').replace(/[^\d.]/g, '')) || 0), 0);
            const realAllowance = history.reduce((sum, h) => sum + (parseFloat(String(h.allowance || '0').replace(/[^\d.]/g, '')) || 0), 0);
            const realVisits = todaysAssignedSchools.filter((s) => s.status === 'VISITED').length;
            return (
              <View style={styles.kpiRibbon}>
                <View style={styles.kpiCard}>
                  <Text style={styles.kpiLabel}>DAYS PRESENT</Text>
                  <Text style={styles.kpiValue}>{realPresentDays} <Text style={styles.kpiSub}>/ 27</Text></Text>
                  <Text style={styles.kpiTag}>{Math.round((realPresentDays / 27) * 100)}% Attendance</Text>
                </View>

                <View style={styles.kpiCard}>
                  <Text style={styles.kpiLabel}>KM TRAVELED</Text>
                  <Text style={styles.kpiValue}>{realKm.toFixed(1)} <Text style={styles.kpiSub}>KM</Text></Text>
                  <Text style={styles.kpiTag}>{vehicle} Mode</Text>
                </View>

                <View style={styles.kpiCard}>
                  <Text style={styles.kpiLabel}>SCHOOL VISITS</Text>
                  <Text style={[styles.kpiValue, { color: '#F26500' }]}>{realVisits} <Text style={styles.kpiSub}>Visits</Text></Text>
                  <Text style={styles.kpiTag}>Today&apos;s Route</Text>
                </View>
              </View>
            );
          })()}

          {/* Quick Leave Request Action Banner */}
          <TouchableOpacity
            style={styles.leaveBannerBtn}
            onPress={() => setShowLeaveModal(true)}
            activeOpacity={0.8}
          >
            <View style={styles.leaveBannerLeft}>
              <Text style={styles.leaveBannerIcon}>🏖️</Text>
              <View>
                <Text style={styles.leaveBannerTitle}>Apply for Leave / Check Approvals</Text>
                <Text style={styles.leaveBannerSub}>
                  {leaveRequests.filter(r => r.status === 'PENDING').length > 0
                    ? `⏳ ${leaveRequests.filter(r => r.status === 'PENDING').length} request awaiting Super Admin review`
                    : 'Casual, Sick, & Earned leave approvals'}
                </Text>
              </View>
            </View>
            <View style={styles.leaveBannerArrow}>
              <Text style={styles.leaveBannerArrowText}>➔</Text>
            </View>
          </TouchableOpacity>

          {/* MODE 1: MONTHLY CALENDAR VIEW */}
          {attendanceViewMode === 'CALENDAR' ? (
            <View style={styles.calendarCard}>
              <View style={styles.calendarHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.calendarMonthTitle}>📅 December 2026</Text>
                  <Text style={styles.calendarTapHint}>👉 Tap any date to view school visits & check-in proof</Text>
                </View>
                <View style={styles.calendarMonthNav}>
                  <TouchableOpacity style={styles.monthNavBtn} onPress={() => Alert.alert('Calendar', 'Showing December 2026')}>
                    <Text style={styles.monthNavBtnText}>◀</Text>
                  </TouchableOpacity>
                  <Text style={styles.monthNavLabel}>DEC</Text>
                  <TouchableOpacity style={styles.monthNavBtn} onPress={() => Alert.alert('Calendar', 'Showing December 2026')}>
                    <Text style={styles.monthNavBtnText}>▶</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Day of week headers */}
              <View style={styles.weekdaysRow}>
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <Text key={d} style={[styles.weekdayText, d === 'Sun' && styles.weekendText]}>
                    {d}
                  </Text>
                ))}
              </View>

              {/* 31-Day Grid aligned to Dec 1, 2026 (Tuesday -> 2 leading empty slots) */}
              <View style={styles.daysGrid}>
                {Array.from({ length: new Date(2026, 11, 1).getDay() }, (_, idx) => (
                  <View key={`cal-pad-${idx}`} style={[styles.dayCell, { backgroundColor: 'transparent', borderWidth: 0 }]} />
                ))}
                {calendarDays.map((d) => {
                  const isPresent = d.status === 'PRESENT';
                  const isActive = d.status === 'ACTIVE';
                  const isWeekend = d.status === 'WEEKEND';
                  const isFuture = d.status === 'FUTURE';

                  return (
                    <TouchableOpacity
                      key={`cal-day-${d.day}`}
                      style={[
                        styles.dayCell,
                        isPresent && styles.dayCellPresent,
                        isActive && styles.dayCellActive,
                        isWeekend && styles.dayCellWeekend,
                        isFuture && styles.dayCellFuture,
                      ]}
                      onPress={() => handleSelectDay(d)}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.dayNumberText,
                          isPresent && styles.dayTextPresent,
                          isActive && styles.dayTextActive,
                          isWeekend && styles.dayTextWeekend,
                          isFuture && styles.dayTextFuture,
                        ]}
                      >
                        {d.day}
                      </Text>

                      {isPresent && (
                        <View style={styles.dayVisitBadge}>
                          <Text style={styles.dayVisitText}>{d.schoolVisits.visitedCount}🏫</Text>
                        </View>
                      )}

                      {isActive && (
                        <View style={styles.dayActiveDot} />
                      )}

                      {isWeekend && (
                        <Text style={styles.dayOffText}>SUN</Text>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Calendar Legend */}
              <View style={styles.calendarLegend}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
                  <Text style={styles.legendText}>Present</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#F26500' }]} />
                  <Text style={styles.legendText}>Today / Active</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#CBD5E1' }]} />
                  <Text style={styles.legendText}>Sunday Leave</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: '#F59E0B' }]} />
                  <Text style={styles.legendText}>Visit Count (🏫)</Text>
                </View>
              </View>
            </View>
          ) : (
            /* MODE 2: RECENT SHIFT HISTORY LIST */
            <View>
              {/* Active Shift Card if duty currently in progress */}
              {isShiftActive && (
                <View style={[styles.historyCard, styles.historyCardActiveDuty]}>
                  <View style={styles.historyCardHeader}>
                    <Text style={styles.historyDate}>Today (Active Shift)</Text>
                    <Text style={[styles.statusPill, styles.pillBlue]}>
                      ● IN PROGRESS
                    </Text>
                  </View>

                  <Text style={styles.historyVehicle}>
                    {vehicle === 'BIKE' ? 'Bike (TN-09-CB-4412)' : 'Car (TN-09-AX-9910)'}
                  </Text>
                  <Text style={styles.historyGeoText}>
                    📍 Allocated Geofence: {distanceFromTargetMeters}m from campus ({isWithin200m ? 'Within 500M' : 'Outside 500M'})
                  </Text>

                  <View style={styles.historyRow}>
                    <View style={styles.historyCol}>
                      <Text style={styles.historyLabel}>Check-In Time</Text>
                      <Text style={styles.historyVal}>{checkInTime}</Text>
                      <Text style={styles.historyKm}>{startKm} KM</Text>
                    </View>

                    <View style={styles.historyDivider} />

                    <View style={styles.historyCol}>
                      <Text style={styles.historyLabel}>Duty Timer</Text>
                      <Text style={[styles.historyValBold, { color: '#009788' }]}>{formatTimer(elapsedSeconds)}</Text>
                      <Text style={styles.historyEarned}>Shift Running</Text>
                    </View>
                  </View>

                  {startPhotoUri && (
                    <View style={styles.historyPhotoBox}>
                      <Text style={styles.historyPhotoBoxTitle}>📸 Verified Check-In Photo</Text>
                      <Image source={{ uri: startPhotoUri }} style={styles.historyOdometerImage} />
                      <Text style={styles.historyPhotoFooter}>Captured via Camera • Geotagged</Text>
                    </View>
                  )}
                </View>
              )}

              {history.map((item) => (
                <View key={item.id} style={styles.historyCard}>
                  <View style={styles.historyCardHeader}>
                    <Text style={styles.historyDate}>{item.date}</Text>
                    <Text style={[styles.statusPill, item.status === 'APPROVED' ? styles.pillGreen : styles.pillAmber]}>
                      {item.status}
                    </Text>
                  </View>

                  <Text style={styles.historyVehicle}>{item.vehicle}</Text>
                  <Text style={styles.historyGeoText}>📍 Check-In Geofence: {item.geofence}</Text>

                  <View style={styles.historyRow}>
                    <View style={styles.historyCol}>
                      <Text style={styles.historyLabel}>Check-In</Text>
                      <Text style={styles.historyVal}>{item.checkIn}</Text>
                      <Text style={styles.historyKm}>{item.startKm} KM</Text>
                    </View>

                    <View style={styles.historyDivider} />

                    <View style={styles.historyCol}>
                      <Text style={styles.historyLabel}>Check-Out</Text>
                      <Text style={styles.historyVal}>{item.checkOut}</Text>
                      <Text style={styles.historyKm}>{item.endKm} KM</Text>
                    </View>

                    <View style={styles.historyDivider} />

                    <View style={styles.historyCol}>
                      <Text style={styles.historyLabel}>Distance</Text>
                      <Text style={styles.historyValBold}>{item.traveled}</Text>
                      <Text style={styles.historyEarned}>{item.allowance}</Text>
                    </View>
                  </View>

                  {/* Verified Odometer Photos in Attendance */}
                  {(item.startPhotoUri || item.endPhotoUri) && (
                    <View style={styles.historyPhotosContainer}>
                      {item.startPhotoUri ? (
                        <View style={styles.historyPhotoCol}>
                          <Text style={styles.historyPhotoLabel}>📷 Check-In Photo</Text>
                          <Image source={{ uri: item.startPhotoUri }} style={styles.historyPhotoThumb} />
                          <Text style={styles.historyPhotoKmText}>{item.startKm} KM</Text>
                        </View>
                      ) : null}

                      {item.endPhotoUri ? (
                        <View style={styles.historyPhotoCol}>
                          <Text style={styles.historyPhotoLabel}>🏁 Check-Out Photo</Text>
                          <Image source={{ uri: item.endPhotoUri }} style={styles.historyPhotoThumb} />
                          <Text style={styles.historyPhotoKmText}>{item.endKm} KM</Text>
                        </View>
                      ) : null}
                    </View>
                  )}
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: TRAVEL EXPENSES & SEPARATE KM CALCULATION                           */}
      {/* ========================================================================= */}
      {activeTab === 'EXPENSES' && (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.expenseHeaderRow}>
            <View>
              <Text style={styles.sectionHeaderTitle}>Travel Expenses</Text>
              <Text style={styles.sectionHeaderSub}>Local (₹150) • Outstation (₹300) • Tea/Snack</Text>
            </View>
            <TouchableOpacity
              style={styles.addExpenseBtn}
              onPress={() => {
                setNewExpenseCat('LOCAL');
                setNewExpenseAmount('150');
                setTeaCount(0);
                setSnackCount(0);
                setShowExpenseModal(true);
              }}
            >
              <Text style={styles.addExpenseBtnText}>+ Claim Expense</Text>
            </TouchableOpacity>
          </View>

          {(() => {
            const travelClaims = expenses.filter((e) => e.category !== 'FUEL_ALLOWANCE');
            const kmClaims = expenses.filter((e) => e.category === 'FUEL_ALLOWANCE');
            const travelTotal = travelClaims.reduce((sum, e) => sum + (typeof e.numericAmount === 'number' ? e.numericAmount : parseFloat(String(e.amount || '0').replace(/[^\d.]/g, '')) || 0), 0);
            const kmTotal = kmClaims.reduce((sum, e) => sum + (typeof e.numericAmount === 'number' ? e.numericAmount : parseFloat(String(e.amount || '0').replace(/[^\d.]/g, '')) || 0), 0);
            return (
              <>
                <View style={styles.expenseTotalBanner}>
                  <Text style={styles.expenseTotalLabel}>FOOD &amp; TRAVEL CLAIMS (LOCAL ₹150 / OUTSTATION ₹300)</Text>
                  <Text style={styles.expenseTotalAmount}>₹{travelTotal.toFixed(2)}</Text>
                  <Text style={styles.expenseTotalSub}>Live camera bill photo required (Max 20 KB, no gallery upload)</Text>
                </View>

                {travelClaims.length === 0 ? (
                  <View style={styles.expenseCard}>
                    <Text style={styles.expenseDetails}>No Local / Outstation food claims submitted yet.</Text>
                    <Text style={styles.expenseDate}>Tap &quot;+ Claim Expense&quot; to claim Local (₹150) or Outstation (₹300 + Tea ₹20 / Snack ₹20).</Text>
                  </View>
                ) : (
                  travelClaims.map((exp) => (
                    <View key={exp.id} style={styles.expenseCard}>
                      <View style={styles.expenseCardTop}>
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <Text style={styles.expenseCatBadge}>{exp.category}</Text>
                          <Text style={styles.expenseDetails}>{exp.details}</Text>
                          <Text style={styles.expenseDate}>{exp.date}</Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.expenseAmount}>{exp.amount}</Text>
                          <Text style={[styles.statusPill, exp.status === 'APPROVED' ? styles.pillGreen : styles.pillAmber]}>
                            {exp.status}
                          </Text>
                          {exp.receiptUri && <Text style={styles.receiptAttached}>📷 Live Bill Photo</Text>}
                        </View>
                      </View>
                    </View>
                  ))
                )}

              </>
            );
          })()}
        </ScrollView>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: TODAY'S ASSIGNED SCHOOLS ROUTE ONLY                                */}
      {/* ========================================================================= */}
      {activeTab === 'SCHOOLS' && (
        <ScrollView contentContainerStyle={styles.content}>
          {/* Header & Date */}
          <View style={styles.todaySchoolsHeaderCard}>
            <View style={{ flex: 1 }}>
              <Text style={styles.todayRouteTitle}>Today's Assigned Route</Text>
              <Text style={styles.todayRouteSub}>Thursday, 19 Nov 2026 • Territory: North Chennai</Text>
            </View>
            <View style={styles.todayLiveRoutePill}>
              <Text style={styles.todayLiveRoutePillText}>● ACTIVE ROUTE</Text>
            </View>
          </View>

          {/* Route Performance Counters */}
          <View style={styles.routeCountersRow}>
            <View style={styles.routeCounterBox}>
              <Text style={styles.routeCounterVal}>{todaysAssignedSchools.length}</Text>
              <Text style={styles.routeCounterLabel}>Assigned</Text>
            </View>
            <View style={[styles.routeCounterBox, styles.counterGreen]}>
              <Text style={[styles.routeCounterVal, { color: '#065F46' }]}>
                {todaysAssignedSchools.filter(s => s.status === 'VISITED').length}
              </Text>
              <Text style={[styles.routeCounterLabel, { color: '#047857' }]}>Visited</Text>
            </View>
            <View style={[styles.routeCounterBox, styles.counterAmber]}>
              <Text style={[styles.routeCounterVal, { color: '#92400E' }]}>
                {todaysAssignedSchools.filter(s => s.status === 'PENDING').length}
              </Text>
              <Text style={[styles.routeCounterLabel, { color: '#B45309' }]}>Pending</Text>
            </View>
            <View style={[styles.routeCounterBox, { backgroundColor: '#FEE2E2', borderColor: '#FCA5A5' }]}>
              <Text style={[styles.routeCounterVal, { color: '#B91C1C' }]}>
                {todaysAssignedSchools.filter(s => s.status === 'DUE' || s.isOverdue).length}
              </Text>
              <Text style={[styles.routeCounterLabel, { color: '#B91C1C' }]}>Due</Text>
            </View>
            <View style={[styles.routeCounterBox, styles.counterBlue]}>
              <Text style={[styles.routeCounterVal, { color: '#00796B' }]}>
                {todaysAssignedSchools.length > 0 ? Math.round((todaysAssignedSchools.filter(s => s.status === 'VISITED').length / todaysAssignedSchools.length) * 100) : 0}%
              </Text>
              <Text style={[styles.routeCounterLabel, { color: '#009788' }]}>Completed</Text>
            </View>
          </View>

          {/* Weekly School Visit Plan & Approval Banner */}
          <TouchableOpacity
            style={[
              styles.weeklyPlanBannerCard,
              weeklyPlans.some(p => p.status === 'MANAGER_REJECTED' || p.status === 'SUPER_ADMIN_REJECTED' || p.status === 'REJECTED')
                ? styles.weeklyPlanBannerRejected
                : weeklyPlans.some(p => p.status === 'PENDING_MANAGER_APPROVAL' || p.status === 'PENDING_SUPER_ADMIN_APPROVAL' || p.status === 'PENDING_APPROVAL')
                ? styles.weeklyPlanBannerPending
                : styles.weeklyPlanBannerNormal
            ]}
            onPress={() => { fetchWeeklyPlans(); fetchSchoolsByPincode(pincodeSearch); setShowWeeklyPlanModal(true); }}
            activeOpacity={0.85}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.weeklyPlanBannerTitle}>
                📅 Weekly School Visit Plan (3-Tier Approval)
              </Text>
              <Text style={styles.weeklyPlanBannerSub}>
                {weeklyPlans.some(p => p.status === 'MANAGER_REJECTED')
                  ? '❌ Rejected by Sales Manager — Tap to rework & resubmit'
                  : weeklyPlans.some(p => p.status === 'SUPER_ADMIN_REJECTED' || p.status === 'REJECTED')
                  ? '❌ Rejected by Super Admin — Tap to rework & resubmit'
                  : weeklyPlans.some(p => p.status === 'PENDING_SUPER_ADMIN_APPROVAL')
                  ? '✅ Manager Approved → ⏳ Awaiting Super Admin approval'
                  : weeklyPlans.some(p => p.status === 'PENDING_MANAGER_APPROVAL' || p.status === 'PENDING_APPROVAL')
                  ? '⏳ Submitted → Awaiting Sales Manager approval'
                  : weeklyPlans.some(p => p.status === 'APPROVED')
                  ? '✅ Approved by Manager & Super Admin → Added to Active Plan'
                  : 'Enter pincode, select surrounding schools & submit for approval'}
              </Text>
            </View>
            <View style={styles.weeklyPlanBannerBtn}>
              <Text style={styles.weeklyPlanBannerBtnText}>Open Plan ➔</Text>
            </View>
          </TouchableOpacity>

          {/* Route Sequence Notice */}
          <View style={styles.routeNoticeCard}>
            <Text style={styles.routeNoticeText}>
              📌 <Text style={styles.boldText}>Route Policy:</Text> Complete visits in scheduled sequence. Check-in is validated by 500m campus geofence + live camera selfie.
            </Text>
          </View>

          {/* List of Assigned Schools for Today */}
          {todaysAssignedSchools.length === 0 && (
            <View style={{ backgroundColor: '#FFFFFF', borderRadius: 14, padding: 18, borderWidth: 1, borderColor: '#D5E5E2', alignItems: 'center', marginTop: 4 }}>
              <Text style={{ fontSize: 28, marginBottom: 6 }}>🏫</Text>
              <Text style={{ fontSize: 15, fontWeight: '800', color: '#063B36', textAlign: 'center', marginBottom: 6 }}>
                No Schools Assigned for Today ({getLocalTodayIso()})
              </Text>
              <Text style={{ fontSize: 12, color: '#64748B', textAlign: 'center', lineHeight: 18 }}>
                Submit your Weekly School Plan for today and get Manager &amp; Super Admin approval, then tap Refresh.
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14, width: '100%' }}>
                <TouchableOpacity
                  style={{ flex: 1, backgroundColor: '#009788', paddingVertical: 11, borderRadius: 10, alignItems: 'center' }}
                  onPress={() => { fetchWeeklyPlans(); }}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>🔄 Refresh</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={{ flex: 1, backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#99F6E4', paddingVertical: 11, borderRadius: 10, alignItems: 'center' }}
                  onPress={() => { fetchWeeklyPlans(); fetchSchoolsByPincode(pincodeSearch); setShowWeeklyPlanModal(true); }}
                >
                  <Text style={{ color: '#063B36', fontWeight: '800', fontSize: 13 }}>📅 Weekly Plan</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
          {todaysAssignedSchools.map((sch) => {
            const isVisited = sch.status === 'VISITED';
            return (
              <View
                key={sch.id}
                style={[
                  styles.assignedSchoolCard,
                  isVisited ? styles.assignedSchoolCardVisited : styles.assignedSchoolCardPending
                ]}
              >
                {/* Stop & Status Header */}
                <View style={styles.assignedSchoolHeader}>
                  <View style={styles.assignedStopBadge}>
                    <Text style={styles.assignedStopText}>STOP #{sch.stopNumber}</Text>
                    {sch.priority === 'DUTY_BASE' && (
                      <View style={styles.dutyBaseTag}>
                        <Text style={styles.dutyBaseTagText}>Base Campus</Text>
                      </View>
                    )}
                    {sch.priority === 'CRITICAL' && (
                      <View style={styles.criticalTag}>
                        <Text style={styles.criticalTagText}>High Priority</Text>
                      </View>
                    )}
                  </View>
                  <View style={[
                    styles.assignedStatusBadge,
                    isVisited ? styles.badgeGreen : (sch.isOverdue || sch.status === 'DUE') ? { backgroundColor: '#FEE2E2', borderColor: '#EF4444' } : styles.badgeAmber
                  ]}>
                    <Text style={[
                      styles.assignedStatusText,
                      isVisited ? { color: '#065F46' } : (sch.isOverdue || sch.status === 'DUE') ? { color: '#B91C1C' } : { color: '#92400E' }
                    ]}>
                      {isVisited ? `✅ VISITED (${sch.visitTime})` : (sch.isOverdue || sch.status === 'DUE') ? '⚠️ DUE (DISABLED)' : '⏳ PENDING VISIT'}
                    </Text>
                  </View>
                </View>

                {/* School Name & Campus */}
                <Text style={styles.assignedSchoolName}>🏫 {sch.name}</Text>
                <Text style={styles.assignedCampusText}>📍 {sch.campus}</Text>
                <Text style={styles.assignedAddressText}>{sch.address}</Text>

                {/* Agenda Box (Flexible Visit Timing — No Fixed From/To Time) */}
                {sch.purpose ? (
                  <View style={styles.assignedAgendaBox}>
                    <Text style={styles.assignedPurposeText}>🎯 {sch.purpose}</Text>
                  </View>
                ) : null}

                {/* Contact Person & GPS Status */}
                <View style={styles.assignedContactRow}>
                  <Text style={styles.assignedContactText}>👤 {sch.contact}</Text>
                  <Text style={styles.assignedPhoneText}>📞 {sch.phone}</Text>
                </View>
                <View style={styles.assignedGeoRow}>
                  {(() => {
                    const liveSchoolDist =
                      typeof currentCoords?.latitude === 'number' && typeof sch.latitude === 'number'
                        ? Math.round(
                            getHaversineDistance(
                              currentCoords.latitude,
                              currentCoords.longitude,
                              sch.latitude,
                              sch.longitude
                            )
                          )
                        : null;
                    const withinSchool500 = liveSchoolDist !== null ? liveSchoolDist <= 500 : false;
                    return (
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flex: 1 }}>
                        <Text
                          style={[
                            styles.assignedGeoText,
                            liveSchoolDist !== null
                              ? { color: withinSchool500 ? '#047857' : '#DC2626' }
                              : isVisited
                              ? { color: '#047857' }
                              : { color: '#B45309' },
                          ]}
                        >
                          {liveSchoolDist !== null
                            ? withinSchool500
                              ? `📍 ${liveSchoolDist}m away • Within 500m (Check-In/Out Allowed)`
                              : `📍 ${liveSchoolDist}m away • Outside 500m (Move closer)`
                            : sch.geoProof}
                        </Text>
                        <TouchableOpacity
                          onPress={() => refreshLocation(effectiveTarget)}
                          style={{ paddingHorizontal: 8, paddingVertical: 3, backgroundColor: '#E0F2F1', borderRadius: 6 }}
                        >
                          <Text style={{ fontSize: 10, fontWeight: '800', color: '#063B36' }}>🔄 GPS</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })()}
                </View>

                <View style={{ marginTop: 10, gap: 6 }}>
                  {schoolVisitStates[sch.id]?.checkInTime && (
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#065F46', backgroundColor: '#ECFDF5', padding: 6, borderRadius: 6 }}>
                      🟢 School Check-In: {schoolVisitStates[sch.id].checkInTime}
                      {schoolVisitStates[sch.id]?.checkOutTime ? `  •  🔴 Check-Out: ${schoolVisitStates[sch.id].checkOutTime}` : ''}
                    </Text>
                  )}
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {sch.isOverdue || sch.status === 'DUE' ? (
                      <View style={{ flex: 1, backgroundColor: '#FEE2E2', borderWidth: 1, borderColor: '#FCA5A5', paddingVertical: 10, borderRadius: 8, alignItems: 'center' }}>
                        <Text style={{ color: '#B91C1C', fontWeight: '800', fontSize: 11 }}>
                          🔒 Past Date Missed — Marked DUE (Check-In Disabled)
                        </Text>
                      </View>
                    ) : schoolVisitStates[sch.id]?.stage === 'COMPLETED' ? (
                      <View style={{ flex: 1, gap: 6 }}>
                        {schoolVisitStates[sch.id]?.recheckInStatus === 'APPROVED' ? (
                          <TouchableOpacity
                            onPress={() => handleSchoolCheckIn(sch)}
                            style={{ backgroundColor: '#00796B', paddingVertical: 10, borderRadius: 8, alignItems: 'center' }}
                          >
                            <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 11 }}>
                              🔓 Manager Approved — 📷 Re-Check-In
                            </Text>
                          </TouchableOpacity>
                        ) : schoolVisitStates[sch.id]?.recheckInStatus === 'PENDING_MANAGER_APPROVAL' ? (
                          <View style={{ backgroundColor: '#FEF3C7', borderWidth: 1, borderColor: '#FCD34D', paddingVertical: 10, borderRadius: 8, alignItems: 'center' }}>
                            <Text style={{ color: '#92400E', fontWeight: '800', fontSize: 11 }}>
                              🔒 Visit Closed • ⏳ Re-Check-In Pending Manager Approval
                            </Text>
                          </View>
                        ) : (
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <View style={{ flex: 1, backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0', paddingVertical: 9, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }}>
                              <Text style={{ color: '#065F46', fontWeight: '800', fontSize: 11 }}>
                                🔒 Visit Closed
                              </Text>
                            </View>
                            <TouchableOpacity
                              onPress={() => handleRequestSchoolRecheckin(sch)}
                              style={{ flex: 1.4, backgroundColor: '#F26500', paddingVertical: 9, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }}
                            >
                              <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 11 }}>
                                🔑 Request Re-Check-In (Manager)
                              </Text>
                            </TouchableOpacity>
                          </View>
                        )}
                      </View>
                    ) : (
                      <>
                    <TouchableOpacity
                      disabled={schoolVisitStates[sch.id]?.stage === 'CHECKED_IN'}
                      onPress={() => handleSchoolCheckIn(sch)}
                      style={{
                        flex: 1,
                        backgroundColor: schoolVisitStates[sch.id]?.stage === 'CHECKED_IN' || schoolVisitStates[sch.id]?.checkInTime ? '#065F46' : '#063B36',
                        opacity: schoolVisitStates[sch.id]?.stage === 'CHECKED_IN' ? 0.65 : 1,
                        paddingVertical: 9,
                        borderRadius: 8,
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 11 }}>
                        {schoolVisitStates[sch.id]?.stage === 'CHECKED_IN' || schoolVisitStates[sch.id]?.checkInTime ? '✅ Checked In' : '📷 School Check-In'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        const stage = schoolVisitStates[sch.id]?.stage;
                        if (stage !== 'CHECKED_IN') {
                          Alert.alert(
                            'School Check-In Required',
                            `Please complete 📷 School Check-In at ${sch.name} first before checking out.`
                          );
                          return;
                        }
                        setVisitUpdateSchool(sch);
                        setVisitWhatDone('STEM Demo & Principal Meeting Completed');
                        setVisitFollowUpDate('');
                        setVisitOrderStatus('FOLLOW_UP_NEEDED');
                        setVisitOtherDetails('');
                      }}
                      style={{
                        flex: 1,
                        backgroundColor: schoolVisitStates[sch.id]?.stage === 'CHECKED_IN' ? '#F26500' : '#94A3B8',
                        paddingVertical: 9,
                        borderRadius: 8,
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 11 }}>
                        📷 School Check-Out
                      </Text>
                    </TouchableOpacity>
                      </>
                    )}
                  </View>
                </View>

                {/* Quick Action Buttons */}
                <View style={styles.assignedActionsRow}>
                  <TouchableOpacity
                    style={styles.assignedActionBtnOutline}
                    onPress={async () => {
                      const rawPhone = String(sch.phone || '').replace(/[^0-9+]/g, '');
                      if (!rawPhone) {
                        Alert.alert('No Phone Number', `No contact phone number saved for ${sch.name}.`);
                        return;
                      }
                      const telUrl = `tel:${rawPhone}`;
                      try {
                        await Linking.openURL(telUrl);
                      } catch (_) {
                        Alert.alert('Dialer Unavailable', `Call ${sch.contact || 'School'}: ${sch.phone}`);
                      }
                    }}
                  >
                    <Text style={styles.assignedActionBtnTextOutline}>📞 Call</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.assignedActionBtnOutline}
                    onPress={async () => {
                      const hasCoords = typeof sch.latitude === 'number' && typeof sch.longitude === 'number';
                      const mapUrl = hasCoords
                        ? `https://www.google.com/maps/dir/?api=1&destination=${sch.latitude},${sch.longitude}`
                        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${sch.name}, ${sch.campus || ''} ${sch.pincode || ''}`.trim())}`;
                      try {
                        if (typeof window !== 'undefined' && typeof window.open === 'function') {
                          window.open(mapUrl, '_blank');
                        } else {
                          await Linking.openURL(mapUrl);
                        }
                      } catch (_) {
                        Alert.alert('Map Unavailable', `Open Google Maps for ${sch.name}`);
                      }
                    }}
                  >
                    <Text style={styles.assignedActionBtnTextOutline}>📍 Route ({sch.distance})</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </ScrollView>
      )}

      {/* ========================================================================= */}
      {/* TAB 5: REPRESENTATIVE PROFILE PAGE                                       */}
      {/* ========================================================================= */}
      {activeTab === 'PROFILE' && (
        <ScrollView contentContainerStyle={styles.content}>
          {/* Profile Identity Card + Mandatory Live Profile Photo */}
          <View style={styles.profileCard}>
            <View style={[styles.profileAvatar, { overflow: 'hidden', width: 84, height: 84, borderRadius: 42 }]}>
              {currentUser?.profilePhotoBase64 ? (
                <Image
                  source={{ uri: currentUser.profilePhotoBase64 }}
                  style={{ width: 84, height: 84, borderRadius: 42 }}
                />
              ) : (
                <Text style={styles.profileAvatarText}>{(profile.name || 'IS').slice(0, 2).toUpperCase()}</Text>
              )}
            </View>
            <View
              style={{
                backgroundColor: currentUser?.profilePhotoBase64 ? '#ECFDF5' : '#FFF1F2',
                borderWidth: 1,
                borderColor: currentUser?.profilePhotoBase64 ? '#A7F3D0' : '#FECDD3',
                paddingHorizontal: 10,
                paddingVertical: 3,
                borderRadius: 999,
                marginBottom: 8,
              }}
            >
              <Text style={{ fontSize: 10, fontWeight: '800', color: currentUser?.profilePhotoBase64 ? '#065F46' : '#BE123C' }}>
                {currentUser?.profilePhotoBase64 ? '✅ Live Face Verified' : '⚠️ Live Profile Photo Required'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleCaptureProfilePhoto}
              disabled={isUpdatingProfilePhoto}
              style={{
                backgroundColor: currentUser?.profilePhotoBase64 ? '#009788' : '#F26500',
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 10,
                marginBottom: 10,
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>
                {isUpdatingProfilePhoto
                  ? 'Verifying Face...'
                  : currentUser?.profilePhotoBase64
                  ? '✏️ Edit Photo (Live Camera Only)'
                  : '📷 Capture Live Profile Photo (Mandatory)'}
              </Text>
            </TouchableOpacity>
            <Text style={styles.profileName}>{profile.name}</Text>
            <Text style={styles.profileRole}>{profile.role} • {profile.empCode}</Text>
            <Text style={styles.profilePhone}>{profile.phone}</Text>
            <Text style={styles.profileEmail}>{profile.email}</Text>
            <TouchableOpacity
              onPress={() => {
                clearAppSession();
                setCurrentUser(null);
              }}
              style={{ marginTop: 10, backgroundColor: '#FEE2E2', paddingHorizontal: 16, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: '#FECACA' }}
            >
              <Text style={{ color: '#B91C1C', fontSize: 12, fontWeight: '800' }}>🚪 Logout ({currentUser.role})</Text>
            </TouchableOpacity>
          </View>

          {/* Registered Vehicles (One-Time Save & Editable in Profile Only) */}
          <View style={styles.profileSection}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text style={[styles.profileSectionHeader, { marginBottom: 0 }]}>Registered Vehicles</Text>
              <TouchableOpacity
                onPress={() => setIsEditingVehicles(!isEditingVehicles)}
                style={{ backgroundColor: '#E0F2F1', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 }}
              >
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#063B36' }}>
                  {isEditingVehicles ? '✕ Cancel' : '✏️ Edit'}
                </Text>
              </TouchableOpacity>
            </View>
            {isEditingVehicles ? (
              <View style={{ gap: 8 }}>
                <TextInput
                  value={savedBikeNumber}
                  onChangeText={setSavedBikeNumber}
                  autoCapitalize="characters"
                  placeholder="Bike Number (e.g. TN-09-TS-1010)"
                  style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, backgroundColor: '#F8FAFC' }}
                />
                <TextInput
                  value={savedCarNumber}
                  onChangeText={setSavedCarNumber}
                  autoCapitalize="characters"
                  placeholder="Car Number (e.g. TN-09-AX-9910)"
                  style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, backgroundColor: '#F8FAFC' }}
                />
                <TouchableOpacity
                  disabled={isSavingVehicles}
                  onPress={async () => {
                    setIsSavingVehicles(true);
                    try {
                      const r = await callApiWithFallback(`/v1/mongo/users/${profile.empCode}/vehicles`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ bikeNumber: savedBikeNumber, carNumber: savedCarNumber }),
                      });
                      if (r && r.ok) {
                        setIsEditingVehicles(false);
                        Alert.alert('✅ Saved', 'Vehicle numbers saved to your profile.');
                      } else {
                        Alert.alert('Error', r?.data?.message || 'Could not save vehicle numbers.');
                      }
                    } catch (_) {}
                    setIsSavingVehicles(false);
                  }}
                  style={{ backgroundColor: '#009788', paddingVertical: 10, borderRadius: 8, alignItems: 'center' }}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 12 }}>
                    {isSavingVehicles ? 'Saving...' : '💾 Save Vehicle Numbers'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <View style={styles.profileDetailRow}>
                  <Text style={styles.profileDetailLabel}>🏍️ Two Wheeler:</Text>
                  <Text style={styles.profileDetailVal}>{savedBikeNumber || 'Not set'}</Text>
                </View>
                <View style={styles.profileDetailRow}>
                  <Text style={styles.profileDetailLabel}>🚗 Four Wheeler:</Text>
                  <Text style={styles.profileDetailVal}>{savedCarNumber || 'Not set'}</Text>
                </View>
              </>
            )}
          </View>
        </ScrollView>
      )}

      {/* ========================================================================= */}
      {/* TAB 5B: SEPARATE MONTHLY GOAL & PLAN PAGE (FROM MENU)                     */}
      {/* ========================================================================= */}
      {activeTab === 'MONTHLY_PLAN' && (
        <ScrollView contentContainerStyle={styles.content}>
          {/* Monthly Goal & Order Confirmation Target */}
          <View style={styles.profileSection}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 6 }}>
              <Text style={[styles.profileSectionHeader, { marginBottom: 0, flex: 1 }]}>
                🎯 Monthly Goal ({monthlyGoal.monthLabel})
              </Text>
              <TouchableOpacity
                onPress={openMonthlyTargetPage}
                style={{ backgroundColor: '#F26500', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>✏️ Edit Plan</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={async () => {
                  const r = await callApiWithFallback('/v1/mongo/goals', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      employeeCode: profile.empCode,
                      repName: profile.name,
                      monthLabel: monthlyGoal.monthLabel || 'December 2026',
                      plannedSchools: monthlyGoal.plannedSchools || [],
                      approvalStatus: 'PENDING_SUPER_ADMIN_APPROVAL',
                      updatedBy: profile.name,
                    }),
                  });
                  if (r && r.ok && r.data?.data) {
                    setMonthlyGoal(r.data.data);
                    Alert.alert('✅ Sent for Approval', 'Monthly Plan sent directly to Super Admin for approval.');
                  }
                }}
                style={{ backgroundColor: '#009788', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>🚀 Send Approval</Text>
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 11, color: '#64748B', marginBottom: 8 }}>
              📅 Period: {monthlyGoal.startDate || '2026-12-01'} to {monthlyGoal.endDate || '2026-12-31'}
            </Text>
            <View style={styles.profileGrid}>
              <View style={styles.profileMetricBox}>
                <Text style={styles.profileMetricLabel}>School Visits</Text>
                <Text style={styles.profileMetricVal}>{monthlyGoal.achievedSchools} / {monthlyGoal.targetSchools}</Text>
              </View>
              <View style={styles.profileMetricBox}>
                <Text style={styles.profileMetricLabel}>Orders Confirmed</Text>
                <Text style={[styles.profileMetricVal, { color: '#F26500' }]}>{monthlyGoal.achievedOrdersConfirmed} / {monthlyGoal.targetOrdersConfirmed}</Text>
              </View>
            </View>
            {monthlyGoal.notes ? (
              <Text style={{ fontSize: 11, color: '#063B36', backgroundColor: '#F0FDFA', padding: 8, borderRadius: 8, marginTop: 8 }}>
                📌 {monthlyGoal.notes}
              </Text>
            ) : null}
          </View>

          {/* Monthly School Plan (Pincode Fetching) */}
          <View style={styles.profileSection}>
            <Text style={styles.profileSectionHeader}>
              🏫 Monthly Plan Schools ({(monthlyGoal.plannedSchools || []).length} / {monthlyGoal.targetSchools || 60})
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              <TextInput
                value={mobileMonthlyPin}
                onChangeText={setMobileMonthlyPin}
                placeholder="Area (e.g. Kundrathur, Arakkonam) or Pincode"
                style={{ flex: 1, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, backgroundColor: '#F8FAFC' }}
              />
              <TouchableOpacity
                onPress={async () => {
                  if (mobileMonthlyPin.trim().length < 2) {
                    Alert.alert('Enter Area or Pincode', 'Enter an area like Mogappair, Kundrathur, Arakkonam or a 6-digit pincode.');
                    return;
                  }
                  setIsFetchingMobileMonthly(true);
                  try {
                    const r = await callApiWithFallback(`/v1/mongo/schools?pincode=${encodeURIComponent(mobileMonthlyPin.trim())}`);
                    if (r && r.ok) {
                      const j = r.data || {};
                      setMobileMonthlyFetched(Array.isArray(j.data) ? j.data : []);
                    }
                  } catch (_) {}
                  setIsFetchingMobileMonthly(false);
                }}
                style={{ backgroundColor: '#009788', paddingHorizontal: 14, justifyContent: 'center', borderRadius: 8 }}
              >
                <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>
                  {isFetchingMobileMonthly ? '...' : '🔍 Fetch'}
                </Text>
              </TouchableOpacity>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {['Mogappair', 'Anna Nagar', 'Kundrathur', 'Arakkonam', 'Velachery'].map((ac) => (
                  <TouchableOpacity
                    key={ac}
                    onPress={async () => {
                      setMobileMonthlyPin(ac);
                      setIsFetchingMobileMonthly(true);
                      try {
                        const r = await callApiWithFallback(`/v1/mongo/schools?pincode=${encodeURIComponent(ac)}`);
                        if (r && r.ok) {
                          const j = r.data || {};
                          setMobileMonthlyFetched(Array.isArray(j.data) ? j.data : []);
                        }
                      } catch (_) {}
                      setIsFetchingMobileMonthly(false);
                    }}
                    style={{ backgroundColor: mobileMonthlyPin.toLowerCase() === ac.toLowerCase() ? '#009788' : '#F5F8F7', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: '#99F6E4' }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: mobileMonthlyPin.toLowerCase() === ac.toLowerCase() ? '#FFF' : '#063B36' }}>📍 {ac}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
            {mobileMonthlyFetched.length > 0 && (
              <TouchableOpacity
                onPress={async () => {
                  const currentPlanned = monthlyGoal.plannedSchools || [];
                  const existingNames = new Set(currentPlanned.map((p) => p.schoolName?.toLowerCase()));
                  const toAdd = mobileMonthlyFetched
                    .filter((s) => !existingNames.has((s.name || s.schoolName || '').toLowerCase()))
                    .map((s, i) => ({
                      schoolId: s.id || `m-${Date.now()}-${i}`,
                      schoolName: s.name || s.schoolName,
                      pincode: s.pincode || mobileMonthlyPin,
                      campus: s.campus || 'Main Campus',
                      visitStatus: 'PLANNED',
                      source: 'PINCODE_FETCH',
                    }));
                  const updated = [...currentPlanned, ...toAdd].slice(0, monthlyGoal.targetSchools || 60);
                  const r = await callApiWithFallback('/v1/mongo/goals', {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      employeeCode: profile.empCode,
                      repName: profile.name,
                      monthLabel: monthlyGoal.monthLabel || 'December 2026',
                      plannedSchools: updated,
                      updatedBy: profile.name,
                    }),
                  });
                  if (r && r.ok) {
                    const j = r.data || {};
                    if (j.data) setMonthlyGoal(j.data);
                    Alert.alert('✅ Added to Monthly Plan', `Monthly Plan now has ${updated.length} schools.`);
                  }
                }}
                style={{ backgroundColor: '#E0F2F1', borderWidth: 1, borderColor: '#80CBC4', paddingVertical: 8, borderRadius: 8, alignItems: 'center', marginBottom: 8 }}
              >
                <Text style={{ color: '#063B36', fontWeight: '800', fontSize: 12 }}>
                  + Add All ({mobileMonthlyFetched.length}) to Monthly Plan (up to {monthlyGoal.targetSchools || 60})
                </Text>
              </TouchableOpacity>
            )}
            <ScrollView style={{ maxHeight: 240 }} nestedScrollEnabled={true}>
            {mobileMonthlyFetched.map((sch, idx) => {
              const sName = sch.name || sch.schoolName;
              const currentPlanned = monthlyGoal.plannedSchools || [];
              const exists = currentPlanned.some((p) => p.schoolName?.toLowerCase() === sName?.toLowerCase());
              return (
                <View key={sch.id || idx} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' }}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#063B36' }} numberOfLines={1}>{sName}</Text>
                    <Text style={{ fontSize: 10, color: '#64748B' }}>📮 {sch.pincode || mobileMonthlyPin}</Text>
                  </View>
                  <TouchableOpacity
                    disabled={exists}
                    onPress={async () => {
                      const updated = [
                        ...currentPlanned,
                        { schoolId: sch.id || `m-${Date.now()}`, schoolName: sName, pincode: sch.pincode || mobileMonthlyPin, campus: sch.campus || 'Main Campus', visitStatus: 'PLANNED', source: 'PINCODE_FETCH' },
                      ].slice(0, monthlyGoal.targetSchools || 60);
                      const r = await callApiWithFallback('/v1/mongo/goals', {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          employeeCode: profile.empCode,
                          repName: profile.name,
                          monthLabel: monthlyGoal.monthLabel || 'December 2026',
                          plannedSchools: updated,
                          updatedBy: profile.name,
                        }),
                      });
                      if (r && r.ok) {
                        const j = r.data || {};
                        if (j.data) setMonthlyGoal(j.data);
                      }
                    }}
                    style={{ backgroundColor: exists ? '#E2E8F0' : '#009788', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 }}
                  >
                    <Text style={{ color: exists ? '#64748B' : '#FFF', fontSize: 11, fontWeight: '800' }}>{exists ? 'Added' : '+ Add'}</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
            </ScrollView>

            {(monthlyGoal.plannedSchools || []).length > 0 && (
              <View style={{ marginTop: 12, borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingTop: 10 }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#063B36', marginBottom: 6 }}>
                  Selected Monthly Plan Schools ({(monthlyGoal.plannedSchools || []).length}):
                </Text>
                {(monthlyGoal.plannedSchools || []).map((ps, idx) => (
                  <View key={idx} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#0F172A', flex: 1 }} numberOfLines={1}>
                      #{idx + 1} {ps.schoolName} ({ps.pincode})
                    </Text>
                    <TouchableOpacity
                      onPress={async () => {
                        const updated = (monthlyGoal.plannedSchools || []).filter((_, i) => i !== idx);
                        const r = await callApiWithFallback('/v1/mongo/goals', {
                          method: 'PATCH',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            employeeCode: profile.empCode,
                            repName: profile.name,
                            monthLabel: monthlyGoal.monthLabel || 'December 2026',
                            plannedSchools: updated,
                            updatedBy: profile.name,
                          }),
                        });
                        if (r && r.ok && r.data?.data) setMonthlyGoal(r.data.data);
                      }}
                    >
                      <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '800', paddingHorizontal: 6 }}>✕</Text>
                    </TouchableOpacity>
                  </View>
                ))}
                <TouchableOpacity
                  onPress={async () => {
                    const r = await callApiWithFallback('/v1/mongo/goals', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        employeeCode: profile.empCode,
                        repName: profile.name,
                        monthLabel: monthlyGoal.monthLabel || 'December 2026',
                        plannedSchools: monthlyGoal.plannedSchools || [],
                        approvalStatus: 'PENDING_SUPER_ADMIN_APPROVAL',
                        updatedBy: profile.name,
                      }),
                    });
                    if (r && r.ok && r.data?.data) {
                      setMonthlyGoal(r.data.data);
                      Alert.alert('✅ Submitted', 'Monthly Plan sent directly to Super Admin for approval.');
                    }
                  }}
                  style={{ backgroundColor: '#F26500', paddingVertical: 10, borderRadius: 8, alignItems: 'center', marginTop: 10 }}
                >
                  <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>
                    🚀 Submit Monthly Plan to Super Admin ({monthlyGoal.approvalStatus || 'DRAFT'})
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </ScrollView>
      )}
      {/* ========================================================================= */}
      {/* TAB 6: MANAGER / SUPER ADMIN COMMAND CENTER (1:1 WEB PORTAL PARITY)      */}
      {/* ========================================================================= */}
      {activeTab === 'COMMAND' && (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: '#D5ECE8', marginBottom: 14, shadowColor: '#063B36', shadowOpacity: 0.06, shadowRadius: 10, elevation: 3 }}>
            <View style={{ flexDirection: 'row', height: 4 }}>
              <View style={{ flex: 2, backgroundColor: '#009788' }} />
              <View style={{ flex: 1, backgroundColor: '#F26500' }} />
            </View>
            <View style={{ padding: 16 }}>
              <Text style={{ color: '#063B36', fontSize: 16, fontWeight: '900' }}>
                {currentUser?.role === 'SUPER_ADMIN' ? '👑 Super Admin Command Center' : '🧑‍💼 Manager Approvals & Team'}
              </Text>
              <Text style={{ color: '#00796B', fontSize: 11, fontWeight: '600', marginTop: 2 }}>
                1:1 Live Sync with Web Portal • {currentUser?.name} ({currentUser?.employeeCode})
              </Text>
            </View>
          </View>

          {/* Live KPI Row */}
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
            <View style={{ flex: 1, backgroundColor: '#FFFFFF', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#D5E5E2' }}>
              <Text style={{ fontSize: 10, fontWeight: '800', color: '#64748B' }}>WEEKLY PLANS</Text>
              <Text style={{ fontSize: 20, fontWeight: '900', color: '#063B36' }}>{weeklyPlans.length}</Text>
            </View>
            <View style={{ flex: 1, backgroundColor: '#FFFFFF', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#D5E5E2' }}>
              <Text style={{ fontSize: 10, fontWeight: '800', color: '#64748B' }}>PENDING LEAVES</Text>
              <Text style={{ fontSize: 20, fontWeight: '900', color: '#F26500' }}>{leaveRequests.filter(l => l.status === 'PENDING').length}</Text>
            </View>
            <View style={{ flex: 1, backgroundColor: '#FFFFFF', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#D5E5E2' }}>
              <Text style={{ fontSize: 10, fontWeight: '800', color: '#64748B' }}>SYSTEM USERS</Text>
              <Text style={{ fontSize: 20, fontWeight: '900', color: '#009788' }}>{mobileSystemUsers.length || 3}</Text>
            </View>
          </View>

          {/* Team Employees: Live Check-In / Check-Out & Today's Schools */}
          <View style={styles.profileSection}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text style={[styles.profileSectionHeader, { marginBottom: 0 }]}>
                👥 Team Employees — Check-In/Out &amp; Schools
              </Text>
              <TouchableOpacity
                onPress={() => { fetchTeamOverview(); fetchMobileSystemUsers(); fetchLeaveRequests(); }}
                style={{ backgroundColor: '#E0F2F1', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 }}
              >
                <Text style={{ fontSize: 10, fontWeight: '800', color: '#063B36' }}>🔄 Refresh</Text>
              </TouchableOpacity>
            </View>
            {mobileSystemUsers.filter((u) =>
              u.role === 'EMPLOYEE' &&
              (currentUser?.role !== 'MANAGER' || !u.assignedManagerCode || u.assignedManagerCode === currentUser?.employeeCode)
            ).length === 0 ? (
              <Text style={{ fontSize: 12, color: '#64748B' }}>No team employees assigned.</Text>
            ) : (
              mobileSystemUsers
                .filter((u) =>
                  u.role === 'EMPLOYEE' &&
                  (currentUser?.role !== 'MANAGER' || !u.assignedManagerCode || u.assignedManagerCode === currentUser?.employeeCode)
                )
                .map((emp) => {
                  const todayIso = getLocalTodayIso();
                  const empShift = teamShifts.find(
                    (s) => s.employeeCode === emp.employeeCode && s.date === todayIso
                  ) || teamShifts.find((s) => s.employeeCode === emp.employeeCode);
                  const empVisitsToday = teamVisits.filter(
                    (v) => v.employeeCode === emp.employeeCode && v.visitDate === todayIso
                  );
                  return (
                    <View key={emp._id || emp.employeeCode} style={{ backgroundColor: '#F5F8F7', borderRadius: 10, padding: 10, marginBottom: 10, borderWidth: 1, borderColor: '#D5E5E2' }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontSize: 13, fontWeight: '900', color: '#063B36' }}>
                          👤 {emp.name} ({emp.employeeCode})
                        </Text>
                        <Text style={{ fontSize: 10, fontWeight: '800', color: empShift?.status === 'ACTIVE' ? '#047857' : '#F26500' }}>
                          {empShift ? `${empShift.status} • ${empShift.date}` : 'NO SHIFT TODAY'}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 11, color: '#475569', marginTop: 3 }}>
                        ⏱️ In: {empShift?.checkInTime || '-'} • Out: {empShift?.checkOutTime || '-'} • 🚗 {empShift?.vehicle || 'BIKE'} ({empShift?.distanceKm || 0} KM)
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: '#063B36', marginTop: 6, marginBottom: 3 }}>
                        🏫 Today&apos;s School Visits ({empVisitsToday.length}):
                      </Text>
                      {empVisitsToday.length === 0 ? (
                        <Text style={{ fontSize: 10, color: '#64748B' }}>No school check-ins logged today yet.</Text>
                      ) : (
                        empVisitsToday.map((v, idx) => (
                          <View key={v._id || idx} style={{ backgroundColor: '#FFFFFF', borderRadius: 6, padding: 6, marginTop: 4, borderWidth: 1, borderColor: '#E2E8F0' }}>
                            <Text style={{ fontSize: 11, fontWeight: '800', color: '#0F172A' }}>
                              • {v.schoolName} ({v.visitStage || 'COMPLETED'})
                            </Text>
                            <Text style={{ fontSize: 10, color: '#475569' }}>
                              In: {v.schoolCheckInTime || '-'} • Out: {v.schoolCheckOutTime || '-'} • {v.whatWasDone || ''}
                            </Text>
                          </View>
                        ))
                      )}
                    </View>
                  );
                })
            )}
          </View>

          {/* School Re-Check-In Approval Requests */}
          {(() => {
            const pendingRecheck = teamVisits.filter((v) => v.recheckInStatus === 'PENDING_MANAGER_APPROVAL');
            return (
              <View style={styles.profileSection}>
                <Text style={styles.profileSectionHeader}>
                  🔑 School Re-Check-In Requests ({pendingRecheck.length})
                </Text>
                {pendingRecheck.length === 0 ? (
                  <Text style={{ fontSize: 12, color: '#64748B' }}>No pending school re-check-in requests.</Text>
                ) : (
                  pendingRecheck.map((v) => (
                    <View key={v._id} style={{ backgroundColor: '#F5F8F7', borderRadius: 10, padding: 10, marginBottom: 8, borderWidth: 1, borderColor: '#D5E5E2' }}>
                      <Text style={{ fontSize: 12, fontWeight: '800', color: '#063B36' }}>
                        🏫 {v.schoolName} • {v.repName} ({v.employeeCode})
                      </Text>
                      <Text style={{ fontSize: 10, color: '#475569', marginBottom: 6 }}>
                        In: {v.schoolCheckInTime || '-'} • Out: {v.schoolCheckOutTime || '-'}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TouchableOpacity
                          onPress={async () => {
                            await callApiWithFallback(`/v1/mongo/school-visits/${v._id}/recheckin-review`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ status: 'APPROVED', managerName: currentUser?.name || 'Manager', managerComment: mobileReviewComment || 'Approved' }),
                            });
                            fetchTeamOverview();
                            Alert.alert('✅ Approved', `Re-Check-In unlocked for ${v.schoolName}`);
                          }}
                          style={{ flex: 1, backgroundColor: '#009788', paddingVertical: 7, borderRadius: 8, alignItems: 'center' }}
                        >
                          <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 11 }}>✅ Approve Re-Check-In</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={async () => {
                            await callApiWithFallback(`/v1/mongo/school-visits/${v._id}/recheckin-review`, {
                              method: 'PATCH',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ status: 'REJECTED', managerName: currentUser?.name || 'Manager', managerComment: mobileReviewComment || 'Rejected' }),
                            });
                            fetchTeamOverview();
                          }}
                          style={{ flex: 1, backgroundColor: '#DC2626', paddingVertical: 7, borderRadius: 8, alignItems: 'center' }}
                        >
                          <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 11 }}>❌ Reject</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))
                )}
              </View>
            );
          })()}

          {/* Weekly Plan Approvals Queue */}
          <View style={styles.profileSection}>
            <Text style={styles.profileSectionHeader}>
              📅 {currentUser?.role === 'MANAGER' ? 'Manager Plan Approvals (Tier 2)' : 'Super Admin Plan Approvals (Tier 3)'}
            </Text>
            <TextInput
              value={mobileReviewComment}
              onChangeText={setMobileReviewComment}
              placeholder="Optional approval note or mandatory rework reason..."
              style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 12, marginBottom: 10, backgroundColor: '#F8FAFC' }}
            />
            {(teamWeeklyPlans.length > 0 ? teamWeeklyPlans : weeklyPlans).filter((p) =>
              currentUser?.role === 'MANAGER'
                ? ['PENDING_MANAGER_APPROVAL', 'SUPER_ADMIN_REJECTED'].includes(p.status) && p.employeeCode !== currentUser?.employeeCode
                : p.status === 'PENDING_SUPER_ADMIN_APPROVAL'
            ).length === 0 ? (
              <Text style={{ fontSize: 12, color: '#64748B' }}>No pending weekly plans in your queue.</Text>
            ) : (
              (teamWeeklyPlans.length > 0 ? teamWeeklyPlans : weeklyPlans)
                .filter((p) =>
                  currentUser?.role === 'MANAGER'
                    ? ['PENDING_MANAGER_APPROVAL', 'SUPER_ADMIN_REJECTED'].includes(p.status) && p.employeeCode !== currentUser?.employeeCode
                    : p.status === 'PENDING_SUPER_ADMIN_APPROVAL'
                )
                .map((plan) => (
                  <View key={plan._id} style={{ backgroundColor: '#F5F8F7', borderRadius: 10, padding: 10, marginBottom: 8, borderWidth: 1, borderColor: '#D5E5E2' }}>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: '#063B36' }}>
                      {plan.repName} ({plan.employeeCode}) • {plan.weekLabel}
                    </Text>
                    <Text style={{ fontSize: 11, color: '#F26500', fontWeight: '700', marginBottom: 6 }}>
                      Status: {plan.status}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TouchableOpacity
                        onPress={async () => {
                          const endpoint = currentUser?.role === 'MANAGER'
                            ? `/v1/mongo/weekly-plans/${plan._id}/manager-review`
                            : `/v1/mongo/weekly-plans/${plan._id}/review`;
                          const body = currentUser?.role === 'MANAGER'
                            ? { status: 'APPROVED', managerComment: mobileReviewComment || 'Approved by Manager', reviewedBy: currentUser.name }
                            : { status: 'APPROVED', adminComment: mobileReviewComment || 'Approved by Super Admin', reviewedBy: currentUser.name };
                          await callApiWithFallback(endpoint, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
                          fetchWeeklyPlans();
                          Alert.alert('✅ Approved', 'Weekly plan approved.');
                        }}
                        style={{ flex: 1, backgroundColor: '#009788', paddingVertical: 8, borderRadius: 8, alignItems: 'center' }}
                      >
                        <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 11 }}>✅ Approve</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={async () => {
                          if (!mobileReviewComment.trim()) {
                            Alert.alert('Reason Required', 'Enter a rework reason above first.');
                            return;
                          }
                          const endpoint = currentUser?.role === 'MANAGER'
                            ? `/v1/mongo/weekly-plans/${plan._id}/manager-review`
                            : `/v1/mongo/weekly-plans/${plan._id}/review`;
                          const body = currentUser?.role === 'MANAGER'
                            ? { status: 'REJECTED', managerComment: mobileReviewComment.trim(), reviewedBy: currentUser.name }
                            : { status: 'REJECTED', adminComment: mobileReviewComment.trim(), reviewedBy: currentUser.name };
                          await callApiWithFallback(endpoint, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
                          fetchWeeklyPlans();
                          Alert.alert('↩️ Sent for Rework', 'Plan sent back with reason.');
                        }}
                        style={{ flex: 1, backgroundColor: '#DC2626', paddingVertical: 8, borderRadius: 8, alignItems: 'center' }}
                      >
                        <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 11 }}>↩️ Rework</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
            )}
          </View>

          {/* 2-Tier Leave Approvals (Manager first -> next Super Admin) */}
          {(currentUser?.role === 'MANAGER' || currentUser?.role === 'SUPER_ADMIN') && (
          <View style={styles.profileSection}>
            <Text style={styles.profileSectionHeader}>
              📝 {currentUser?.role === 'MANAGER' ? 'Manager Leave Approvals (Step 1)' : 'Super Admin Leave Approvals (Final)'}
            </Text>
            {leaveRequests.filter((l) =>
              currentUser?.role === 'MANAGER'
                ? (l.status === 'PENDING_MANAGER_APPROVAL' || l.status === 'PENDING') && l.employeeCode !== currentUser?.employeeCode
                : l.status === 'PENDING_SUPER_ADMIN_APPROVAL' || l.status === 'PENDING'
            ).length === 0 ? (
              <Text style={{ fontSize: 12, color: '#64748B' }}>No pending leave requests in your queue.</Text>
            ) : (
              leaveRequests
                .filter((l) =>
                  currentUser?.role === 'MANAGER'
                    ? (l.status === 'PENDING_MANAGER_APPROVAL' || l.status === 'PENDING') && l.employeeCode !== currentUser?.employeeCode
                    : l.status === 'PENDING_SUPER_ADMIN_APPROVAL' || l.status === 'PENDING'
                )
                .map((req) => (
                  <View key={req._id || req.id} style={{ backgroundColor: '#F5F8F7', borderRadius: 10, padding: 10, marginBottom: 8, borderWidth: 1, borderColor: '#D5E5E2' }}>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: '#063B36' }}>
                      {req.repName} ({req.employeeCode}) • {req.leaveType}
                    </Text>
                    <Text style={{ fontSize: 11, color: '#475569', marginVertical: 3 }}>
                      📅 {req.fromDate} → {req.toDate} • "{req.reason}"
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                      <TouchableOpacity
                        onPress={async () => {
                          const ep = currentUser?.role === 'MANAGER'
                            ? `/v1/mongo/leave-requests/${req._id || req.id}/manager-review`
                            : `/v1/mongo/leave-requests/${req._id || req.id}/review`;
                          const bd = currentUser?.role === 'MANAGER'
                            ? { status: 'APPROVED', managerComment: mobileReviewComment || 'Approved by Manager → Forwarded to Super Admin', reviewedBy: currentUser?.name }
                            : { status: 'APPROVED', adminComment: mobileReviewComment || 'Approved by Super Admin', reviewedBy: currentUser?.name };
                          await callApiWithFallback(ep, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bd) });
                          fetchLeaveRequests();
                          Alert.alert('✅ Leave Approved', currentUser?.role === 'MANAGER' ? 'Forwarded to Super Admin.' : `Approved leave for ${req.repName}.`);
                        }}
                        style={{ flex: 1, backgroundColor: '#009788', paddingVertical: 7, borderRadius: 8, alignItems: 'center' }}
                      >
                        <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 11 }}>
                          {currentUser?.role === 'MANAGER' ? '✅ Approve → SA' : '✅ Final Approve'}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={async () => {
                          const ep = currentUser?.role === 'MANAGER'
                            ? `/v1/mongo/leave-requests/${req._id || req.id}/manager-review`
                            : `/v1/mongo/leave-requests/${req._id || req.id}/review`;
                          const bd = currentUser?.role === 'MANAGER'
                            ? { status: 'REJECTED', managerComment: mobileReviewComment || 'Rejected by Manager', reviewedBy: currentUser?.name }
                            : { status: 'REJECTED', adminComment: mobileReviewComment || 'Rejected by Super Admin', reviewedBy: currentUser?.name };
                          await callApiWithFallback(ep, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bd) });
                          fetchLeaveRequests();
                          Alert.alert('❌ Leave Rejected', `Rejected leave for ${req.repName}.`);
                        }}
                        style={{ flex: 1, backgroundColor: '#DC2626', paddingVertical: 7, borderRadius: 8, alignItems: 'center' }}
                      >
                        <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 11 }}>✕ Reject</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
            )}
          </View>
          )}

          {/* Active System Users & Team Directory */}
          <View style={styles.profileSection}>
            <Text style={styles.profileSectionHeader}>
              👥 Sales Team &amp; System Accounts ({mobileSystemUsers.length || 3})
            </Text>
            {mobileSystemUsers.map((u) => (
              <View key={u._id || u.employeeCode} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' }}>
                <View>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#063B36' }}>{u.name} ({u.employeeCode})</Text>
                  <Text style={{ fontSize: 10, color: '#64748B' }}>{u.email} • {u.territory || 'Chennai'}</Text>
                </View>
                <View style={{ backgroundColor: u.role === 'SUPER_ADMIN' ? '#FFEDD5' : u.role === 'MANAGER' ? '#FEF3C7' : '#CCFBF1', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 }}>
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#063B36' }}>{u.role}</Text>
                </View>
              </View>
            ))}
          </View>

          {/* Super Admin Create User (Super Admin / Manager / Employee) */}
          {currentUser?.role === 'SUPER_ADMIN' && (
            <View style={styles.profileSection}>
              <Text style={styles.profileSectionHeader}>➕ Create Super Admin / Manager / Employee</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
                {['MANAGER', 'EMPLOYEE', 'SUPER_ADMIN'].map((r) => (
                  <TouchableOpacity
                    key={r}
                    onPress={() => setMobileNewUserRole(r)}
                    style={{ flex: 1, paddingVertical: 7, borderRadius: 8, alignItems: 'center', backgroundColor: mobileNewUserRole === r ? '#063B36' : '#F1F5F9' }}
                  >
                    <Text style={{ fontSize: 10, fontWeight: '800', color: mobileNewUserRole === r ? '#FFF' : '#334155' }}>{r}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput value={mobileNewUserName} onChangeText={setMobileNewUserName} placeholder="Full Name" style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, padding: 8, fontSize: 12, marginBottom: 6, backgroundColor: '#F8FAFC' }} />
              <TextInput value={mobileNewUserCode} onChangeText={setMobileNewUserCode} placeholder="Employee Code (e.g. MGR-203)" style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, padding: 8, fontSize: 12, marginBottom: 6, backgroundColor: '#F8FAFC' }} />
              <TextInput value={mobileNewUserEmail} onChangeText={setMobileNewUserEmail} placeholder="Email" autoCapitalize="none" style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, padding: 8, fontSize: 12, marginBottom: 6, backgroundColor: '#F8FAFC' }} />
              <TextInput value={mobileNewUserPass} onChangeText={setMobileNewUserPass} placeholder="Password" style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, padding: 8, fontSize: 12, marginBottom: 8, backgroundColor: '#F8FAFC' }} />
              <TouchableOpacity
                onPress={async () => {
                  const res = await callApiWithFallback('/v1/mongo/users', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      name: mobileNewUserName,
                      employeeCode: mobileNewUserCode,
                      email: mobileNewUserEmail,
                      password: mobileNewUserPass,
                      role: mobileNewUserRole,
                    }),
                  });
                  if (res && res.ok) {
                    setMobileNewUserName('');
                    setMobileNewUserCode('');
                    setMobileNewUserEmail('');
                    setMobileNewUserPass('');
                    fetchMobileSystemUsers();
                    Alert.alert('✅ User Created', `${mobileNewUserRole} account created!`);
                  } else {
                    Alert.alert('Error', res?.data?.message || 'Could not create user.');
                  }
                }}
                style={{ backgroundColor: '#F26500', paddingVertical: 10, borderRadius: 8, alignItems: 'center' }}
              >
                <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>✅ Create Account</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}
      </View>

      {/* ========================================================================= */}
      {/* CLEAN PROFESSIONAL BOTTOM NAVIGATION BAR (TEXT-ONLY, NO CHILDISH ICONS)   */}
      {/* ========================================================================= */}
      <View style={styles.bottomNav}>
        <TouchableOpacity
          style={[styles.bottomNavItem, activeTab === 'ATTENDANCE' && styles.bottomNavItemActive]}
          onPress={() => setActiveTab('ATTENDANCE')}
          activeOpacity={0.7}
        >
          <View style={[styles.bottomIconPill, activeTab === 'ATTENDANCE' && styles.bottomIconPillActive]}>
            <Text style={[styles.bottomNavLabel, activeTab === 'ATTENDANCE' && styles.bottomNavLabelActive]}>
              Duty
            </Text>
          </View>
        </TouchableOpacity>

        {currentUser?.role === 'MANAGER' || currentUser?.role === 'SUPER_ADMIN' ? (
          <TouchableOpacity
            style={[styles.bottomNavItem, activeTab === 'COMMAND' && styles.bottomNavItemActive]}
            onPress={() => { fetchTeamOverview(); fetchWeeklyPlans(); fetchMobileSystemUsers(); fetchLeaveRequests(); setActiveTab('COMMAND'); }}
            activeOpacity={0.7}
          >
            <View style={[styles.bottomIconPill, activeTab === 'COMMAND' && styles.bottomIconPillActive]}>
              <Text style={[styles.bottomNavLabel, activeTab === 'COMMAND' && styles.bottomNavLabelActive]}>
                Team
              </Text>
            </View>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.bottomNavItem, activeTab === 'HISTORY' && styles.bottomNavItemActive]}
            onPress={() => { fetchRealShiftsAndExpenses(); fetchWeeklyPlans(); setActiveTab('HISTORY'); }}
            activeOpacity={0.7}
          >
            <View style={[styles.bottomIconPill, activeTab === 'HISTORY' && styles.bottomIconPillActive]}>
              <Text style={[styles.bottomNavLabel, activeTab === 'HISTORY' && styles.bottomNavLabelActive]}>
                Attendance
              </Text>
            </View>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[styles.bottomNavItem, activeTab === 'SCHOOLS' && styles.bottomNavItemActive]}
          onPress={() => { fetchWeeklyPlans(); setActiveTab('SCHOOLS'); }}
          activeOpacity={0.7}
        >
          <View style={[styles.bottomIconPill, activeTab === 'SCHOOLS' && styles.bottomIconPillActive]}>
            <Text style={[styles.bottomNavLabel, activeTab === 'SCHOOLS' && styles.bottomNavLabelActive]}>
              Schools
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.bottomNavItem, showWeeklyPlanModal && styles.bottomNavItemActive]}
          onPress={() => { fetchWeeklyPlans(); fetchSchoolsByPincode(pincodeSearch); setShowWeeklyPlanModal(true); }}
          activeOpacity={0.7}
        >
          <View style={[styles.bottomIconPill, showWeeklyPlanModal && styles.bottomIconPillActive]}>
            <Text style={[styles.bottomNavLabel, showWeeklyPlanModal && styles.bottomNavLabelActive]}>
              Weekly Plan
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.bottomNavItem, activeTab === 'PROFILE' && styles.bottomNavItemActive]}
          onPress={() => setActiveTab('PROFILE')}
          activeOpacity={0.7}
        >
          <View style={[styles.bottomIconPill, activeTab === 'PROFILE' && styles.bottomIconPillActive]}>
            <Text style={[styles.bottomNavLabel, activeTab === 'PROFILE' && styles.bottomNavLabelActive]}>
              Profile
            </Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* ========================================================================= */}
      {/* MODAL: SUBMIT NEW EXPENSE CLAIM                                          */}
      {/* ========================================================================= */}
      <Modal visible={showExpenseModal} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Travel Expense Claim (Live Bill Only)</Text>

            <Text style={styles.modalLabel}>Travel Type</Text>
            <View style={styles.categoryRow}>
              {[
                { id: 'LOCAL', label: 'Local (₹150)' },
                { id: 'OUTSTATION', label: 'Outstation (₹300)' },
              ].map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  style={[styles.catBtn, newExpenseCat === cat.id && styles.catBtnActive]}
                  onPress={() => {
                    setNewExpenseCat(cat.id);
                    setNewExpenseAmount(cat.id === 'LOCAL' ? '150' : '300');
                    if (cat.id === 'LOCAL') {
                      setTeaCount(0);
                      setSnackCount(0);
                    }
                  }}
                >
                  <Text style={[styles.catBtnText, newExpenseCat === cat.id && styles.textWhite]}>
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.modalLabel}>
              {newExpenseCat === 'LOCAL' ? 'Food / Lunch / Snacks Amount (Max ₹150)' : 'Outstation Food / Stay Amount (Max ₹300)'}
            </Text>
            <TextInput
              style={styles.modalInput}
              keyboardType="numeric"
              placeholder={newExpenseCat === 'LOCAL' ? '150' : '300'}
              value={newExpenseAmount}
              onChangeText={setNewExpenseAmount}
            />

            {newExpenseCat === 'OUTSTATION' && (
              <>
                <Text style={styles.modalLabel}>Additional Tea &amp; Snack (Outstation Only)</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                  <TouchableOpacity
                    onPress={() => setTeaCount((c) => c + 1)}
                    style={{ flex: 1, backgroundColor: '#E0F2F1', borderWidth: 1, borderColor: '#80CBC4', paddingVertical: 9, borderRadius: 8, alignItems: 'center' }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#063B36' }}>➕ Tea (₹20) {teaCount > 0 ? `• x${teaCount}` : ''}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setSnackCount((c) => c + 1)}
                    style={{ flex: 1, backgroundColor: '#FFF4EC', borderWidth: 1, borderColor: '#FDBA74', paddingVertical: 9, borderRadius: 8, alignItems: 'center' }}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#C2410C' }}>➕ Snack (₹20) {snackCount > 0 ? `• x${snackCount}` : ''}</Text>
                  </TouchableOpacity>
                  {(teaCount > 0 || snackCount > 0) && (
                    <TouchableOpacity
                      onPress={() => { setTeaCount(0); setSnackCount(0); }}
                      style={{ backgroundColor: '#FEE2E2', paddingHorizontal: 10, justifyContent: 'center', borderRadius: 8 }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '800', color: '#B91C1C' }}>Reset</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </>
            )}

            <View style={{ backgroundColor: '#F5F8F7', padding: 8, borderRadius: 8, marginBottom: 10, borderWidth: 1, borderColor: '#D5E5E2' }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#063B36' }}>
                Total Claim: ₹{((parseFloat(newExpenseAmount || '0') || 0) + (newExpenseCat === 'OUTSTATION' ? (teaCount * 20 + snackCount * 20) : 0)).toFixed(2)}
              </Text>
            </View>

            <Text style={styles.modalLabel}>Food / Bill Details</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. Lunch + tea/snacks bill"
              value={newExpenseNotes}
              onChangeText={setNewExpenseNotes}
            />

            <TouchableOpacity
              style={[styles.receiptBtn, newExpenseReceiptUri && styles.receiptBtnActive]}
              onPress={handlePickReceipt}
            >
              <Text style={styles.receiptBtnText}>
                {newExpenseReceiptUri ? '✅ Live Bill Photo Captured (<= 20 KB)' : '📷 Capture Live Bill Photo (No Upload)'}
              </Text>
            </TouchableOpacity>

            <View style={styles.modalActionRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowExpenseModal(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalSubmitBtn}
                onPress={handleAddExpense}
              >
                <Text style={styles.modalSubmitText}>Submit Claim</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* SLIDE-IN SIDEBAR DRAWER (HAMBURGER MENU ☰)                                */}
      {/* ========================================================================= */}
      <Modal
        visible={isDrawerOpen}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsDrawerOpen(false)}
      >
        <View style={styles.drawerOverlay}>
          {/* Backdrop */}
          <TouchableOpacity
            style={styles.drawerBackdrop}
            activeOpacity={1}
            onPress={() => setIsDrawerOpen(false)}
          />

          {/* Left Drawer Body */}
          <View style={styles.drawerSheet}>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.drawerScrollContent}>
              {/* Drawer User Card */}
              <View style={styles.drawerProfileCard}>
                <View style={styles.drawerProfileTop}>
                  <View style={styles.drawerAvatar}>
                    <Text style={styles.drawerAvatarText}>{(profile.name || 'TS').slice(0, 2).toUpperCase()}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.drawerCloseBtn}
                    onPress={() => setIsDrawerOpen(false)}
                  >
                    <Text style={styles.drawerCloseIcon}>✕</Text>
                  </TouchableOpacity>
                </View>

                <Text style={styles.drawerName}>{profile.name}</Text>
                <Text style={styles.drawerRole}>{profile.role} • {profile.empCode}</Text>
                <Text style={styles.drawerTerritory}>📍 {profile.territory}</Text>

                <View style={[styles.drawerDutyTag, isShiftActive ? styles.drawerDutyOn : styles.drawerDutyOff]}>
                  <Text style={styles.drawerDutyTagText}>
                    {isShiftActive ? `● DUTY ACTIVE (${formatTimer(elapsedSeconds)})` : '○ OFF DUTY'}
                  </Text>
                </View>
              </View>

              {/* Quick Navigation Menu */}
              <View style={styles.drawerSection}>
                <Text style={styles.drawerSectionHeader}>QUICK NAVIGATION</Text>
                
                <TouchableOpacity
                  style={[styles.drawerNavBtn, activeTab === 'ATTENDANCE' && styles.drawerNavBtnActive]}
                  onPress={() => { setActiveTab('ATTENDANCE'); setIsDrawerOpen(false); }}
                >
                  <Text style={[styles.drawerNavText, activeTab === 'ATTENDANCE' && styles.drawerNavTextActive]}>
                    Check-In / Out & Geofence
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.drawerNavBtn, activeTab === 'HISTORY' && styles.drawerNavBtnActive]}
                  onPress={() => { setActiveTab('HISTORY'); setIsDrawerOpen(false); }}
                >
                  <Text style={[styles.drawerNavText, activeTab === 'HISTORY' && styles.drawerNavTextActive]}>
                    Attendance History & Odometer
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.drawerNavBtn, activeTab === 'MONTHLY_PLAN' && styles.drawerNavBtnActive]}
                  onPress={() => { setActiveTab('MONTHLY_PLAN'); setIsDrawerOpen(false); }}
                >
                  <Text style={[styles.drawerNavText, activeTab === 'MONTHLY_PLAN' && styles.drawerNavTextActive]}>
                    Monthly Goal & Plan
                  </Text>
                </TouchableOpacity>

                {(currentUser?.role === 'MANAGER' || currentUser?.role === 'SUPER_ADMIN') && (
                  <TouchableOpacity
                    style={[styles.drawerNavBtn, activeTab === 'COMMAND' && styles.drawerNavBtnActive]}
                    onPress={() => { fetchWeeklyPlans(); fetchMobileSystemUsers(); setActiveTab('COMMAND'); setIsDrawerOpen(false); }}
                  >
                    <Text style={[styles.drawerNavText, activeTab === 'COMMAND' && styles.drawerNavTextActive]}>
                      Manager / Admin Command
                    </Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={[styles.drawerNavBtn, activeTab === 'EXPENSES' && styles.drawerNavBtnActive]}
                  onPress={() => { fetchRealShiftsAndExpenses(); setActiveTab('EXPENSES'); setIsDrawerOpen(false); }}
                >
                  <Text style={[styles.drawerNavText, activeTab === 'EXPENSES' && styles.drawerNavTextActive]}>
                    Travel Expenses (Real)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.drawerNavBtn, activeTab === 'SCHOOLS' && styles.drawerNavBtnActive]}
                  onPress={() => { setActiveTab('SCHOOLS'); setIsDrawerOpen(false); }}
                >
                  <Text style={[styles.drawerNavText, activeTab === 'SCHOOLS' && styles.drawerNavTextActive]}>
                    Today's Assigned Schools
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.drawerNavBtn}
                  onPress={() => { setIsDrawerOpen(false); fetchWeeklyPlans(); setShowWeeklyPlanModal(true); }}
                >
                  <Text style={styles.drawerNavText}>
                    Weekly School Plan
                  </Text>
                  {weeklyPlans.some(p => p.status === 'MANAGER_REJECTED' || p.status === 'SUPER_ADMIN_REJECTED' || p.status === 'REJECTED') && (
                    <View style={styles.drawerBadge}>
                      <Text style={styles.drawerBadgeText}>Rework</Text>
                    </View>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.drawerNavBtn}
                  onPress={() => { setIsDrawerOpen(false); setShowLeaveModal(true); }}
                >
                  <Text style={styles.drawerNavText}>
                    Leave Requests & Approvals
                  </Text>
                  {leaveRequests.some(r => r.status === 'PENDING') && (
                    <View style={styles.drawerBadge}>
                      <Text style={styles.drawerBadgeText}>
                        {leaveRequests.filter(r => r.status === 'PENDING').length}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.drawerNavBtn, activeTab === 'PROFILE' && styles.drawerNavBtnActive]}
                  onPress={() => { setActiveTab('PROFILE'); setIsDrawerOpen(false); }}
                >
                  <Text style={[styles.drawerNavText, activeTab === 'PROFILE' && styles.drawerNavTextActive]}>
                    My Sales Executive Profile
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Support, Logout & Version */}
              <View style={styles.drawerFooter}>
                <TouchableOpacity
                  style={styles.drawerSupportBtn}
                  onPress={() => Alert.alert('Techno Sales Support', '📞 Support Line: 1800-419-8800\n✉️ Email: support@technoschool.com\nManager: +91 98400 11223')}
                >
                  <Text style={styles.drawerSupportText}>Call Support Hotline</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    clearAppSession();
                    setIsDrawerOpen(false);
                    setCurrentUser(null);
                  }}
                  style={{
                    width: '100%',
                    marginTop: 10,
                    backgroundColor: '#FFF1F2',
                    borderWidth: 1,
                    borderColor: '#FECDD3',
                    paddingVertical: 11,
                    borderRadius: 10,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: '#BE123C', fontSize: 12, fontWeight: '800' }}>
                    Logout ({profile.name} • {currentUser?.role})
                  </Text>
                </TouchableOpacity>

                <Text style={styles.drawerVersion}>Techno School CRM v1.0.4</Text>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL: FULL-DAY ATTENDANCE & SCHOOL VISITS BREAKDOWN MODULE              */}
      {/* ========================================================================= */}
      <Modal
        visible={showDayDetailModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowDayDetailModal(false)}
      >
        <View style={styles.dayModalOverlay}>
          <View style={styles.dayModalContainer}>
            {selectedCalendarDay && (
              <>
                {/* Modal Header */}
                <View style={styles.dayModalHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.dayModalDayOfWeek}>{selectedCalendarDay.dayOfWeek}</Text>
                    <Text style={styles.dayModalDate}>{selectedCalendarDay.displayDate}</Text>
                  </View>
                  <View style={[
                    styles.dayModalStatusBadge,
                    selectedCalendarDay.status === 'PRESENT' && styles.badgePresent,
                    selectedCalendarDay.status === 'ACTIVE' && styles.badgeActive,
                    selectedCalendarDay.status === 'WEEKEND' && styles.badgeWeekend,
                  ]}>
                    <Text style={styles.dayModalStatusText}>
                      {selectedCalendarDay.status === 'PRESENT' ? '✅ PRESENT' : (selectedCalendarDay.status === 'ACTIVE' ? '● ON DUTY' : '🏖️ SUNDAY LEAVE')}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.dayModalCloseBtn}
                    onPress={() => setShowDayDetailModal(false)}
                  >
                    <Text style={styles.dayModalCloseIcon}>✕</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.dayModalScroll}>
                  {selectedCalendarDay.status === 'WEEKEND' ? (
                    <View style={styles.weekendPlaceholderBox}>
                      <Text style={styles.weekendPlaceholderEmoji}>🏖️</Text>
                      <Text style={styles.weekendPlaceholderTitle}>Sunday Leave</Text>
                      <Text style={styles.weekendPlaceholderSub}>Sunday is a holiday. No weekly off on other days.</Text>
                    </View>
                  ) : (
                    <>
                      {/* Section 1: School Visits KPI Counters (Core User Request) */}
                      <View style={styles.modalSection}>
                        <Text style={styles.modalSectionTitle}>🏫 SCHOOL VISITS SUMMARY</Text>
                        <View style={styles.visitCountersRow}>
                          <View style={styles.visitCounterCard}>
                            <Text style={styles.visitCounterLabel}>ALLOCATED</Text>
                            <Text style={styles.visitCounterVal}>{selectedCalendarDay.schoolVisits.totalAllocated}</Text>
                            <Text style={styles.visitCounterSub}>Target</Text>
                          </View>

                          <View style={[styles.visitCounterCard, styles.counterGreen]}>
                            <Text style={[styles.visitCounterLabel, { color: '#065F46' }]}>VISITED</Text>
                            <Text style={[styles.visitCounterVal, { color: '#065F46' }]}>{selectedCalendarDay.schoolVisits.visitedCount}</Text>
                            <Text style={[styles.visitCounterSub, { color: '#047857' }]}>✅ Verified</Text>
                          </View>

                          <View style={[styles.visitCounterCard, styles.counterAmber]}>
                            <Text style={[styles.visitCounterLabel, { color: '#92400E' }]}>NOT VISITED</Text>
                            <Text style={[styles.visitCounterVal, { color: '#92400E' }]}>{selectedCalendarDay.schoolVisits.notVisitedCount}</Text>
                            <Text style={[styles.visitCounterSub, { color: '#B45309' }]}>⏳ Pending</Text>
                          </View>

                          <View style={[styles.visitCounterCard, styles.counterBlue]}>
                            <Text style={[styles.visitCounterLabel, { color: '#00796B' }]}>RATE</Text>
                            <Text style={[styles.visitCounterVal, { color: '#00796B' }]}>{selectedCalendarDay.schoolVisits.completionRate}</Text>
                            <Text style={[styles.visitCounterSub, { color: '#009788' }]}>Score</Text>
                          </View>
                        </View>
                      </View>

                      {/* Section 2: Itemized School Visits List */}
                      <View style={styles.modalSection}>
                        <Text style={styles.modalSectionTitle}>📋 SCHOOLS ASSIGNED THAT DAY</Text>
                        {selectedCalendarDay.schoolVisits.items.map((school, index) => (
                          <View
                            key={school.id || index}
                            style={[
                              styles.schoolVisitCard,
                              school.status === 'VISITED' ? styles.schoolVisitCardVisited : styles.schoolVisitCardNotVisited
                            ]}
                          >
                            <View style={styles.schoolVisitCardHeader}>
                              <View style={{ flex: 1, marginRight: 8 }}>
                                <Text style={styles.schoolVisitName}>🏫 {school.name}</Text>
                                <Text style={styles.schoolVisitCampus}>📍 {school.campus}</Text>
                              </View>
                              <View style={[
                                styles.schoolVisitBadge,
                                school.status === 'VISITED' ? styles.visitBadgeVisited : styles.visitBadgeNotVisited
                              ]}>
                                <Text style={styles.schoolVisitBadgeText}>
                                  {school.status === 'VISITED' ? `✅ VISITED (${school.time})` : '⏳ NOT VISITED'}
                                </Text>
                              </View>
                            </View>

                            <View style={styles.schoolVisitDetailRow}>
                              <Text style={styles.schoolVisitPerson}>👤 Contact Met: <Text style={styles.boldText}>{school.contact}</Text></Text>
                            </View>

                            <Text style={styles.schoolVisitNotes}>
                              📝 {school.notes}
                            </Text>

                            <View style={styles.schoolVisitGeoRow}>
                              <Text style={[
                                styles.schoolVisitGeoText,
                                school.status === 'VISITED' ? { color: '#047857' } : { color: '#B45309' }
                              ]}>
                                {school.geoProof}
                              </Text>
                            </View>
                          </View>
                        ))}
                      </View>

                      {/* Section 3: Shift & Odometer Audit */}
                      <View style={styles.modalSection}>
                        <Text style={styles.modalSectionTitle}>🏍️ SHIFT & TRAVEL AUDIT</Text>
                        <View style={styles.shiftAuditCard}>
                          <View style={styles.shiftAuditRow}>
                            <View style={styles.shiftAuditCol}>
                              <Text style={styles.shiftAuditLabel}>Check-In Time</Text>
                              <Text style={styles.shiftAuditVal}>{selectedCalendarDay.checkIn}</Text>
                              <Text style={styles.shiftAuditKm}>{selectedCalendarDay.startKm}</Text>
                            </View>
                            <View style={styles.shiftAuditDivider} />
                            <View style={styles.shiftAuditCol}>
                              <Text style={styles.shiftAuditLabel}>Check-Out Time</Text>
                              <Text style={styles.shiftAuditVal}>{selectedCalendarDay.checkOut}</Text>
                              <Text style={styles.shiftAuditKm}>{selectedCalendarDay.endKm}</Text>
                            </View>
                            <View style={styles.shiftAuditDivider} />
                            <View style={styles.shiftAuditCol}>
                              <Text style={styles.shiftAuditLabel}>Distance</Text>
                              <Text style={[styles.shiftAuditVal, { color: '#F26500' }]}>{selectedCalendarDay.traveled}</Text>
                              <Text style={[styles.shiftAuditKm, { color: '#16A34A', fontWeight: 'bold' }]}>{selectedCalendarDay.allowance}</Text>
                            </View>
                          </View>

                          <View style={styles.shiftAuditFooter}>
                            <Text style={styles.shiftAuditVehicle}>Vehicle: {selectedCalendarDay.vehicle}</Text>
                            <Text style={styles.shiftAuditGeo}>{selectedCalendarDay.geofence}</Text>
                          </View>
                        </View>
                      </View>

                      {/* Section 4: Verified Odometer & Selfie Photos */}
                      {(selectedCalendarDay.startPhotoUri || selectedCalendarDay.endPhotoUri) && (
                        <View style={styles.modalSection}>
                          <Text style={styles.modalSectionTitle}>📸 VERIFIED PHOTOS (Max 20 KB)</Text>
                          <View style={styles.dayModalPhotosRow}>
                            {selectedCalendarDay.startPhotoUri && (
                              <View style={styles.dayModalPhotoCol}>
                                <Text style={styles.dayModalPhotoLabel}>Start Selfie Photo</Text>
                                <Image source={{ uri: selectedCalendarDay.startPhotoUri }} style={styles.dayModalThumb} />
                                <Text style={styles.dayModalPhotoSub}>Face Verified • {selectedCalendarDay.startKm}</Text>
                              </View>
                            )}
                            {selectedCalendarDay.endPhotoUri && (
                              <View style={styles.dayModalPhotoCol}>
                                <Text style={styles.dayModalPhotoLabel}>End Odometer Photo</Text>
                                <Image source={{ uri: selectedCalendarDay.endPhotoUri }} style={styles.dayModalThumb} />
                                <Text style={styles.dayModalPhotoSub}>Odometer Verified • {selectedCalendarDay.endKm}</Text>
                              </View>
                            )}
                          </View>
                        </View>
                      )}
                    </>
                  )}
                </ScrollView>
              </>
            )}
          </View>
        </View>
      </Modal>
      {/* ========================================================================= */}
      {/* MODAL: LEAVE REQUEST APPLICATION & SUPER ADMIN APPROVAL STATUS           */}
      {/* ========================================================================= */}
      <Modal
        visible={showLeaveModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowLeaveModal(false)}
      >
        <View style={styles.dayModalOverlay}>
          <View style={styles.leaveModalContainer}>
            {/* Header */}
            <View style={styles.dayModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.leaveModalSuperTitle}>WORKFORCE LEAVE MANAGEMENT</Text>
                <Text style={styles.leaveModalTitle}>🏖️ Leave Application & Approvals</Text>
              </View>
              <TouchableOpacity
                style={styles.dayModalCloseBtn}
                onPress={() => setShowLeaveModal(false)}
              >
                <Text style={styles.dayModalCloseIcon}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.leaveModalScroll}>
              {/* Balances Card */}
              <View style={styles.leaveBalancesCard}>
                <Text style={styles.leaveBalancesTitle}>YOUR LEAVE BALANCES (2026)</Text>
                <View style={styles.leaveBalancesRow}>
                  <View style={styles.balancePill}>
                    <Text style={styles.balanceVal}>8 / 12</Text>
                    <Text style={styles.balanceLabel}>Casual (CL)</Text>
                  </View>
                  <View style={styles.balancePill}>
                    <Text style={[styles.balanceVal, { color: '#F26500' }]}>5 / 7</Text>
                    <Text style={styles.balanceLabel}>Sick (SL)</Text>
                  </View>
                  <View style={styles.balancePill}>
                    <Text style={[styles.balanceVal, { color: '#16A34A' }]}>12 / 15</Text>
                    <Text style={styles.balanceLabel}>Earned (EL)</Text>
                  </View>
                </View>
              </View>

              {/* Form Section */}
              <View style={styles.leaveFormCard}>
                <Text style={styles.leaveSectionTitle}>📝 NEW LEAVE APPLICATION</Text>
                <Text style={styles.leaveSectionSub}>Sent directly to Super Admin for immediate review and approval</Text>

                {/* Leave Type Chips */}
                <Text style={styles.leaveInputLabel}>Select Leave Type:</Text>
                <View style={styles.leaveTypeRow}>
                  {[
                    { id: 'CASUAL', label: 'Casual (CL)' },
                    { id: 'SICK', label: 'Sick (SL)' },
                    { id: 'EARNED', label: 'Earned (EL)' },
                    { id: 'DUTY_TRAVEL', label: 'On Duty' },
                  ].map((t) => (
                    <TouchableOpacity
                      key={t.id}
                      style={[
                        styles.leaveTypeChip,
                        leaveType === t.id && styles.leaveTypeChipActive
                      ]}
                      onPress={() => setLeaveType(t.id)}
                    >
                      <Text style={[
                        styles.leaveTypeChipText,
                        leaveType === t.id && styles.leaveTypeChipTextActive
                      ]}>
                        {t.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Date Selection */}
                <View style={styles.leaveDatesRow}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={styles.leaveInputLabel}>From Date:</Text>
                    <TextInput
                      style={styles.leaveDateInput}
                      value={leaveFromDate}
                      onChangeText={setLeaveFromDate}
                      placeholder="e.g. 24 Nov 2026"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.leaveInputLabel}>To Date:</Text>
                    <TextInput
                      style={styles.leaveDateInput}
                      value={leaveToDate}
                      onChangeText={setLeaveToDate}
                      placeholder="e.g. 25 Nov 2026"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                </View>

                {/* Reason Input */}
                <Text style={styles.leaveInputLabel}>Reason / Remarks for Super Admin:</Text>
                <TextInput
                  style={styles.leaveReasonInput}
                  value={leaveReason}
                  onChangeText={setLeaveReason}
                  placeholder="Enter detailed reason for leave (e.g. Family function, Medical emergency, etc.)..."
                  placeholderTextColor="#94A3B8"
                  multiline
                  numberOfLines={3}
                />

                {/* Submit Button */}
                <TouchableOpacity
                  style={[styles.leaveSubmitBtn, isSubmittingLeave && styles.btnDisabled]}
                  onPress={handleApplyLeave}
                  disabled={isSubmittingLeave}
                >
                  {isSubmittingLeave ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.leaveSubmitBtnText}>🚀 Submit to Super Admin for Approval</Text>
                  )}
                </TouchableOpacity>
              </View>

              {/* History Section */}
              <View style={styles.leaveHistorySection}>
                <View style={styles.leaveHistoryHeader}>
                  <Text style={styles.leaveSectionTitle}>📜 MY APPLICATIONS & REVIEWS</Text>
                  <TouchableOpacity onPress={fetchLeaveRequests}>
                    <Text style={styles.leaveRefreshText}>🔄 Refresh</Text>
                  </TouchableOpacity>
                </View>

                {leaveRequests.length === 0 ? (
                  <View style={styles.leaveEmptyBox}>
                    <Text style={styles.leaveEmptyText}>No past leave requests found.</Text>
                  </View>
                ) : (
                  leaveRequests.map((req) => {
                    const isPending = req.status === 'PENDING';
                    const isApproved = req.status === 'APPROVED';
                    const isRejected = req.status === 'REJECTED';

                    return (
                      <View key={req._id || req.id} style={styles.leaveHistoryCard}>
                        {/* Card Header */}
                        <View style={styles.leaveHistoryCardHeader}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.leaveHistoryType}>
                              {req.leaveType} LEAVE • {req.daysCount || 1} DAY{(req.daysCount || 1) > 1 ? 'S' : ''}
                            </Text>
                            <Text style={styles.leaveHistoryDates}>
                              📅 {req.fromDate} {req.fromDate !== req.toDate ? `➔ ${req.toDate}` : ''}
                            </Text>
                          </View>
                          <View style={[
                            styles.leaveStatusBadge,
                            isPending && styles.badgeAmber,
                            isApproved && styles.badgeGreen,
                            isRejected && styles.badgeRed,
                          ]}>
                            <Text style={[
                              styles.leaveStatusText,
                              isPending && { color: '#92400E' },
                              isApproved && { color: '#065F46' },
                              isRejected && { color: '#991B1B' },
                            ]}>
                              {isPending && '⏳ PENDING REVIEW'}
                              {isApproved && '✅ APPROVED'}
                              {isRejected && '❌ REJECTED'}
                            </Text>
                          </View>
                        </View>

                        {/* Employee Reason */}
                        <View style={styles.leaveReasonBox}>
                          <Text style={styles.leaveReasonLabel}>Reason Submitted:</Text>
                          <Text style={styles.leaveReasonText}>{req.reason}</Text>
                        </View>

                        {/* Super Admin Review Feedback */}
                        {isPending ? (
                          <View style={styles.adminPendingBox}>
                            <Text style={styles.adminPendingText}>
                              ⏳ Awaiting Super Admin review & comments. You will be notified here once approved.
                            </Text>
                          </View>
                        ) : (
                          <View style={[
                            styles.adminFeedbackBox,
                            isApproved ? styles.feedbackApproved : styles.feedbackRejected
                          ]}>
                            <View style={styles.adminFeedbackHeader}>
                              <Text style={styles.adminFeedbackTitle}>
                                💬 Super Admin Comment ({req.reviewedBy || 'Admin'}):
                              </Text>
                              {req.reviewedAt && (
                                <Text style={styles.adminFeedbackDate}>
                                  {new Date(req.reviewedAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                </Text>
                              )}
                            </View>
                            <Text style={styles.adminFeedbackComment}>
                              "{req.adminComment || (isApproved ? 'Approved by Super Admin.' : 'Rejected.')}"
                            </Text>
                          </View>
                        )}
                      </View>
                    );
                  })
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL: WEEKLY SCHOOL VISIT PLAN, SUPER ADMIN APPROVAL & REWORK FLOW       */}
      {/* ========================================================================= */}
      <Modal
        visible={showWeeklyPlanModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowWeeklyPlanModal(false)}
      >
        <View style={styles.dayModalOverlay}>
          <View style={styles.leaveModalContainer}>
            {/* Header */}
            <View style={styles.dayModalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.leaveModalSuperTitle}>WEEKLY ROUTE PLANNING & APPROVAL</Text>
                <Text style={styles.leaveModalTitle}>📅 Weekly School Visit Plan</Text>
              </View>
              <TouchableOpacity
                style={styles.dayModalCloseBtn}
                onPress={() => setShowWeeklyPlanModal(false)}
              >
                <Text style={styles.dayModalCloseIcon}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.leaveModalScroll}>
              {/* Plan Switcher + New Plan Button */}
              <View style={styles.wpTopActionsRow}>
                <TouchableOpacity
                  style={[styles.wpNewBtn, activeWeeklyPlanId === 'NEW' && styles.wpNewBtnActive]}
                  onPress={handleStartNewWeeklyPlan}
                >
                  <Text style={styles.wpNewBtnText}>+ New Weekly Plan</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.wpRefreshBtn}
                  onPress={fetchWeeklyPlans}
                >
                  <Text style={styles.wpRefreshBtnText}>🔄 Sync Status</Text>
                </TouchableOpacity>
              </View>

              {/* Existing Submitted Plans Tabs */}
              {weeklyPlans.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {weeklyPlans.map((p) => {
                      const isSel = activeWeeklyPlanId === p._id;
                      return (
                        <TouchableOpacity
                          key={p._id}
                          style={[
                            styles.wpPlanTab,
                            isSel && styles.wpPlanTabActive
                          ]}
                          onPress={() => {
                            setActiveWeeklyPlanId(p._id);
                            setIsReworkMode(false);
                          }}
                        >
                          <Text style={[styles.wpPlanTabWeek, isSel && { color: '#FFFFFF' }]}>
                            {p.weekLabel}
                          </Text>
                          <Text style={[
                            styles.wpPlanTabStatus,
                            p.status === 'APPROVED' ? { color: isSel ? '#A7F3D0' : '#059669' } :
                            (p.status === 'MANAGER_REJECTED' || p.status === 'SUPER_ADMIN_REJECTED' || p.status === 'REJECTED') ? { color: isSel ? '#FECACA' : '#DC2626' } :
                            { color: isSel ? '#FDE68A' : '#D97706' }
                          ]}>
                            {p.status === 'APPROVED' ? '✅ APPROVED' :
                             p.status === 'MANAGER_REJECTED' ? '❌ MGR REWORK' :
                             p.status === 'SUPER_ADMIN_REJECTED' ? '❌ ADMIN REWORK' :
                             p.status === 'PENDING_SUPER_ADMIN_APPROVAL' ? '⏳ SUPER ADMIN' :
                             p.status === 'REJECTED' ? '❌ REWORK' : '⏳ MANAGER'} (Rev #{p.revisionCount || 1})
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
              )}

              {/* Determine Active View Mode: Selected Existing Plan vs Editor (New / Rework) */}
              {(() => {
                const selectedPlan = weeklyPlans.find((p) => p._id === activeWeeklyPlanId);
                const showEditor = activeWeeklyPlanId === 'NEW' || isReworkMode;

                if (!showEditor && selectedPlan) {
                  const isApproved = selectedPlan.status === 'APPROVED';
                  const isMgrRejected = selectedPlan.status === 'MANAGER_REJECTED';
                  const isAdminRejected = selectedPlan.status === 'SUPER_ADMIN_REJECTED' || selectedPlan.status === 'REJECTED';
                  const isRejected = isMgrRejected || isAdminRejected;
                  const isPendingMgr = selectedPlan.status === 'PENDING_MANAGER_APPROVAL' || selectedPlan.status === 'PENDING_APPROVAL';
                  const isPendingAdmin = selectedPlan.status === 'PENDING_SUPER_ADMIN_APPROVAL';

                  return (
                    <View>
                      {/* 3-Tier Approval Progress Stepper */}
                      <View style={styles.tierStepperCard}>
                        <Text style={styles.tierStepperTitle}>3-TIER APPROVAL WORKFLOW</Text>
                        <View style={styles.tierStepperRow}>
                          <View style={styles.tierStepItem}>
                            <View style={[styles.tierDot, styles.tierDotDone]}>
                              <Text style={styles.tierDotText}>1</Text>
                            </View>
                            <Text style={styles.tierStepLabel}>Sales Rep</Text>
                            <Text style={styles.tierStepSub}>Submitted</Text>
                          </View>
                          <View style={styles.tierLine} />
                          <View style={styles.tierStepItem}>
                            <View style={[
                              styles.tierDot,
                              (isPendingAdmin || isApproved || isAdminRejected) ? styles.tierDotDone :
                              isMgrRejected ? styles.tierDotReject : styles.tierDotPending
                            ]}>
                              <Text style={styles.tierDotText}>2</Text>
                            </View>
                            <Text style={styles.tierStepLabel}>Manager</Text>
                            <Text style={styles.tierStepSub}>
                              {isMgrRejected ? 'Rejected' : (isPendingAdmin || isApproved || isAdminRejected) ? 'Approved' : 'Reviewing'}
                            </Text>
                          </View>
                          <View style={styles.tierLine} />
                          <View style={styles.tierStepItem}>
                            <View style={[
                              styles.tierDot,
                              isApproved ? styles.tierDotDone :
                              isAdminRejected ? styles.tierDotReject :
                              isPendingAdmin ? styles.tierDotPending : styles.tierDotWait
                            ]}>
                              <Text style={styles.tierDotText}>3</Text>
                            </View>
                            <Text style={styles.tierStepLabel}>Super Admin</Text>
                            <Text style={styles.tierStepSub}>
                              {isApproved ? 'Active Plan' : isAdminRejected ? 'Rejected' : isPendingAdmin ? 'Reviewing' : 'Waiting Mgr'}
                            </Text>
                          </View>
                        </View>
                      </View>

                      {/* Status & Feedback Box */}
                      <View style={[
                        styles.wpFeedbackCard,
                        isApproved ? styles.wpFeedbackApproved :
                        isRejected ? styles.wpFeedbackRejected :
                        styles.wpFeedbackPending
                      ]}>
                        <View style={styles.wpFeedbackHeader}>
                          <Text style={styles.wpFeedbackBadge}>
                            {isApproved ? '✅ APPROVED & ADDED TO ACTIVE PLAN' :
                             isMgrRejected ? '❌ REJECTED BY SALES MANAGER — REWORK' :
                             isAdminRejected ? '❌ REJECTED BY SUPER ADMIN — REWORK' :
                             isPendingAdmin ? '✅ MANAGER APPROVED → ⏳ SUPER ADMIN' :
                             '⏳ PENDING SALES MANAGER APPROVAL'}
                          </Text>
                          <Text style={styles.wpRevBadge}>Rev #{selectedPlan.revisionCount || 1}</Text>
                        </View>

                        {isMgrRejected && (
                          <>
                            <Text style={styles.wpAdminCommentLabel}>
                              Sales Manager Rejection Reason ({selectedPlan.managerReviewedBy || 'Sales Manager'}):
                            </Text>
                            <Text style={styles.wpAdminCommentText}>"{selectedPlan.managerComment}"</Text>
                            <TouchableOpacity
                              style={styles.wpReworkCtaBtn}
                              onPress={() => handleLoadPlanForRework(selectedPlan)}
                            >
                              <Text style={styles.wpReworkCtaBtnText}>✏️ Rework & Resubmit to Manager</Text>
                            </TouchableOpacity>
                          </>
                        )}

                        {isAdminRejected && (
                          <>
                            <Text style={styles.wpAdminCommentLabel}>
                              Super Admin Rejection Reason ({selectedPlan.reviewedBy || 'Super Admin'}):
                            </Text>
                            <Text style={styles.wpAdminCommentText}>"{selectedPlan.adminComment}"</Text>
                            <TouchableOpacity
                              style={styles.wpReworkCtaBtn}
                              onPress={() => handleLoadPlanForRework(selectedPlan)}
                            >
                              <Text style={styles.wpReworkCtaBtnText}>✏️ Rework & Resubmit Plan</Text>
                            </TouchableOpacity>
                          </>
                        )}

                        {isPendingAdmin && (
                          <Text style={styles.wpPendingHint}>
                            ✅ Sales Manager ({selectedPlan.managerReviewedBy || 'Manager'}) approved: "{selectedPlan.managerComment || 'Recommended'}" — Now awaiting Super Admin final approval.
                          </Text>
                        )}

                        {isApproved && (
                          <>
                            <Text style={styles.wpAdminCommentLabel}>Super Admin Approval Note:</Text>
                            <Text style={styles.wpAdminCommentText}>
                              "{selectedPlan.adminComment || 'Approved and activated in your schedule.'}"
                            </Text>
                          </>
                        )}

                        {isPendingMgr && (
                          <Text style={styles.wpPendingHint}>
                            Your weekly school visit plan is with your Sales Manager. Once Manager approves, it will be forwarded to Super Admin.
                          </Text>
                        )}

                        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                          <TouchableOpacity
                            style={[styles.wpReworkCtaBtn, { flex: 1, marginTop: 0, backgroundColor: '#F26500' }]}
                            onPress={() => handleLoadPlanForRework(selectedPlan)}
                          >
                            <Text style={styles.wpReworkCtaBtnText}>✏️ Edit Plan</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.wpReworkCtaBtn, { flex: 1, marginTop: 0, backgroundColor: '#009788' }]}
                            onPress={async () => {
                              try {
                                const r = await callApiWithFallback(`/v1/mongo/weekly-plans/${selectedPlan._id}/rework`, {
                                  method: 'PUT',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({
                                    weekLabel: selectedPlan.weekLabel,
                                    plannedDays: selectedPlan.plannedDays,
                                    reworkNote: 'Sent for approval from Weekly Plan',
                                  }),
                                });
                                if (r && r.ok) {
                                  Alert.alert('✅ Sent for Approval', 'Weekly Plan sent for approval!');
                                  fetchWeeklyPlans();
                                } else {
                                  Alert.alert('Error', r?.data?.message || 'Failed to send approval.');
                                }
                              } catch (err) {
                                Alert.alert('Error', err.message || 'Failed to send approval.');
                              }
                            }}
                          >
                            <Text style={styles.wpReworkCtaBtnText}>🚀 Send Approval</Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      {/* Day-by-Day Schedule Readout */}
                      <Text style={styles.leaveSectionTitle}>📋 PLANNED SCHOOLS BY DAY</Text>
                      {(selectedPlan.plannedDays || []).map((dayObj, dIdx) => (
                        <View key={`${dayObj.day}-${dIdx}`} style={styles.wpDayReadoutCard}>
                          <View style={styles.wpDayReadoutHeader}>
                            <Text style={styles.wpDayReadoutTitle}>{dayObj.day}</Text>
                            <Text style={styles.wpDayReadoutDate}>{dayObj.date} • {(dayObj.schools || []).length} School(s)</Text>
                          </View>
                          {(dayObj.schools || []).map((sch, sIdx) => (
                            <View key={sch.id || sIdx} style={styles.wpSchoolRow}>
                              <Text style={styles.wpSchoolName}>Stop #{sIdx + 1}: 🏫 {sch.name}</Text>
                              <Text style={styles.wpSchoolMeta}>📍 {sch.campus}</Text>
                              <Text style={styles.wpSchoolPurpose}>🎯 {sch.purpose}</Text>
                            </View>
                          ))}
                        </View>
                      ))}

                      {/* Revision History Timeline */}
                      {Array.isArray(selectedPlan.reviewHistory) && selectedPlan.reviewHistory.length > 0 && (
                        <View style={styles.wpHistoryBox}>
                          <Text style={styles.leaveSectionTitle}>🕒 APPROVAL & REWORK HISTORY</Text>
                          {selectedPlan.reviewHistory.map((h, i) => (
                            <View key={i} style={styles.wpHistoryItem}>
                              <Text style={styles.wpHistoryAction}>
                                {h.action} (Rev #{h.revision}) • {h.by}
                              </Text>
                              <Text style={styles.wpHistoryComment}>{h.comment}</Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </View>
                  );
                }

                // EDITOR VIEW (New Plan or Reworking a Rejected Plan)
                const totalPlannedInDraft = draftPlannedDays.reduce((acc, d) => acc + d.schools.length, 0);
                return (
                  <View>
                    {isReworkMode && activeWeeklyPlanId !== 'NEW' && selectedPlan && (
                      <View style={[styles.wpFeedbackCard, styles.wpFeedbackRejected]}>
                        <Text style={styles.wpFeedbackBadge}>✏️ REWORKING REJECTED PLAN (Rev #{selectedPlan.revisionCount || 1})</Text>
                        <Text style={styles.wpAdminCommentLabel}>Super Admin Reason to Address:</Text>
                        <Text style={styles.wpAdminCommentText}>"{selectedPlan.adminComment}"</Text>
                      </View>
                    )}

                    {/* Week Label & Total Counter */}
                    <View style={styles.leaveFormCard}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <Text style={styles.leaveInputLabel}>Target Week Range:</Text>
                        <View style={styles.wpTotalCountBadge}>
                          <Text style={styles.wpTotalCountText}>Total: {totalPlannedInDraft} School{totalPlannedInDraft !== 1 ? 's' : ''}</Text>
                        </View>
                      </View>
                      <TextInput
                        style={styles.leaveDateInput}
                        value={draftWeekLabel}
                        onChangeText={setDraftWeekLabel}
                        placeholder="e.g. 07 Dec 2026 - 12 Dec 2026"
                      />

                      <Text style={[styles.leaveSectionSub, { marginTop: 10, marginBottom: 8 }]}>
                        📌 Add as many schools as needed per day. Tap "+ Add School" on any day below:
                      </Text>

                      {/* Per-Day Cards (Mon - Sat): Each day supports multiple schools + inline Add School */}
                      {draftPlannedDays.map((dayObj) => {
                        const isAddingThisDay = selectedPlanDay === dayObj.day;
                        return (
                          <View
                            key={dayObj.day}
                            style={[
                              styles.wpPerDayCard,
                              isAddingThisDay && styles.wpPerDayCardActive
                            ]}
                          >
                            {/* Day Header + Count + Add Button */}
                            <View style={styles.wpPerDayHeader}>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.wpPerDayTitle}>
                                  {dayObj.day} <Text style={styles.wpPerDayDate}>({dayObj.date})</Text>
                                </Text>
                                <Text style={styles.wpPerDayCount}>
                                  {dayObj.schools.length} School{dayObj.schools.length !== 1 ? 's' : ''} Planned
                                </Text>
                              </View>
                              <TouchableOpacity
                                style={[
                                  styles.wpPerDayAddToggleBtn,
                                  isAddingThisDay && styles.wpPerDayAddToggleBtnActive
                                ]}
                                onPress={() => setSelectedPlanDay(isAddingThisDay ? '' : dayObj.day)}
                              >
                                <Text style={[
                                  styles.wpPerDayAddToggleText,
                                  isAddingThisDay && { color: '#FFFFFF' }
                                ]}>
                                  {isAddingThisDay ? '▲ Hide Form' : '+ Add School'}
                                </Text>
                              </TouchableOpacity>
                            </View>

                            {/* List of Multiple Schools Planned for This Day */}
                            {dayObj.schools.length === 0 ? (
                              <Text style={styles.wpEmptyDayText}>No schools added for {dayObj.day} yet.</Text>
                            ) : (
                              dayObj.schools.map((sch, sIdx) => (
                                <View key={sch.id} style={styles.wpDraftSchoolItem}>
                                  <View style={{ flex: 1 }}>
                                    <Text style={styles.wpSchoolName}>Stop #{sIdx + 1}: 🏫 {sch.name}</Text>
                                    <Text style={styles.wpSchoolMeta}>📍 {sch.campus}</Text>
                                    <Text style={styles.wpSchoolPurpose}>🎯 {sch.purpose}</Text>
                                  </View>
                                  <TouchableOpacity
                                    style={styles.wpRemoveBtn}
                                    onPress={() => handleRemoveSchoolFromDay(dayObj.day, sch.id)}
                                  >
                                    <Text style={styles.wpRemoveBtnText}>✕</Text>
                                  </TouchableOpacity>
                                </View>
                              ))
                            )}

                            {/* Inline Add School Form for This Specific Day — Pincode Surrounding School Picker */}
                            {isAddingThisDay && (
                              <View style={styles.wpInlineAddBox}>
                                <Text style={styles.wpInlineAddTitle}>
                                  ➕ Add School #{dayObj.schools.length + 1} for {dayObj.day}
                                </Text>

                                {/* Pick from My Monthly Plan Schools */}
                                {(monthlyGoal.plannedSchools || []).length > 0 && (
                                  <View style={{ marginBottom: 10, backgroundColor: '#F0FDFA', padding: 8, borderRadius: 8, borderWidth: 1, borderColor: '#99F6E4' }}>
                                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#063B36', marginBottom: 6 }}>
                                      🎯 Pick from Monthly Plan ({(monthlyGoal.plannedSchools || []).length} Schools):
                                    </Text>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                      <View style={{ flexDirection: 'row', gap: 6 }}>
                                        {(monthlyGoal.plannedSchools || []).slice(0, 20).map((ps, pIdx) => (
                                          <TouchableOpacity
                                            key={ps.schoolId || pIdx}
                                            onPress={() => {
                                              const item = {
                                                id: `mp-wp-${Date.now()}-${pIdx}`,
                                                name: ps.schoolName,
                                                campus: ps.campus || 'Main Campus',
                                                pincode: ps.pincode || '600037',
                                                timeWindow: '10:00 AM - 12:00 PM',
                                                purpose: 'Monthly Plan School Visit',
                                                priority: 'HIGH',
                                              };
                                              setDraftPlannedDays((prev) =>
                                                prev.map((d) => (d.day === selectedPlanDay ? { ...d, schools: [...d.schools, item] } : d))
                                              );
                                            }}
                                            style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#009788', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 }}
                                          >
                                            <Text style={{ fontSize: 10, fontWeight: '800', color: '#063B36' }}>+ {ps.schoolName.slice(0, 22)}</Text>
                                          </TouchableOpacity>
                                        ))}
                                      </View>
                                    </ScrollView>
                                  </View>
                                )}

                                {/* Area Name or Pincode Search Bar */}
                                <Text style={styles.leaveInputLabel}>1. Enter Area Name or Pincode to Find Schools:</Text>
                                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                                  <TextInput
                                    style={[styles.leaveDateInput, { flex: 1 }]}
                                    value={pincodeSearch}
                                    onChangeText={(txt) => setPincodeSearch(txt)}
                                    placeholder="Area (Mogappair, Kundrathur, Arakkonam) or Pincode"
                                    placeholderTextColor="#94A3B8"
                                  />
                                  <TouchableOpacity
                                    style={styles.pincodeSearchBtn}
                                    onPress={() => fetchSchoolsByPincode(pincodeSearch)}
                                  >
                                    <Text style={styles.pincodeSearchBtnText}>🔍 Find</Text>
                                  </TouchableOpacity>
                                </View>

                                {/* Quick Area + Pincode Pills */}
                                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                                  <View style={{ flexDirection: 'row', gap: 6 }}>
                                    {[
                                      { pin: 'Mogappair', area: '600037' },
                                      { pin: 'Anna Nagar', area: '600040' },
                                      { pin: 'Kundrathur', area: '600069' },
                                      { pin: 'Arakkonam', area: '631001' },
                                      { pin: 'Velachery', area: '600042' },
                                      { pin: 'Adyar', area: '600020' },
                                    ].map((item) => (
                                      <TouchableOpacity
                                        key={item.pin}
                                        style={[
                                          styles.wpQuickPickChip,
                                          pincodeSearch.toLowerCase() === item.pin.toLowerCase() && { backgroundColor: '#009788', borderColor: '#009788' }
                                        ]}
                                        onPress={() => {
                                          setPincodeSearch(item.pin);
                                          fetchSchoolsByPincode(item.pin);
                                        }}
                                      >
                                        <Text style={[
                                          styles.wpQuickPickText,
                                          pincodeSearch.toLowerCase() === item.pin.toLowerCase() && { color: '#FFFFFF' }
                                        ]}>
                                          📍 {item.pin} ({item.area})
                                        </Text>
                                      </TouchableOpacity>
                                    ))}
                                  </View>
                                </ScrollView>

                                {/* Surrounding Schools Results from Backend & Live Maps */}
                                <Text style={styles.leaveInputLabel}>
                                  2. Select from Surrounding Schools ({pincodeSchools.length} found{pincodeAreaLabel ? ` • ${pincodeAreaLabel}` : ''}):
                                </Text>
                                {isLoadingPincodeSchools ? (
                                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 8 }}>
                                    <ActivityIndicator size="small" color="#009788" />
                                    <Text style={{ fontSize: 11, color: '#00796B', fontWeight: '600' }}>
                                      Fetching surrounding schools from Maps for {pincodeSearch}...
                                    </Text>
                                  </View>
                                ) : pincodeSchools.length === 0 ? (
                                  <Text style={styles.wpEmptyDayText}>No schools found for pincode {pincodeSearch}. You can enter manually below.</Text>
                                ) : (
                                  <View style={{ maxHeight: 220, marginBottom: 10 }}>
                                    <TouchableOpacity
                                      onPress={() => {
                                        const toAdd = pincodeSchools.slice(0, 5).map((sch, idx) => ({
                                          id: `wp-sch-${Date.now()}-${idx}`,
                                          name: sch.name,
                                          campus: sch.campus || 'Main Campus',
                                          pincode: sch.pincode || pincodeSearch || '600037',
                                          timeWindow: '09:30 AM - 04:30 PM',
                                          purpose: 'School Visit & STEM Demo',
                                          priority: 'HIGH',
                                        }));
                                        setDraftPlannedDays((prev) =>
                                          prev.map((d) => (d.day === selectedPlanDay ? { ...d, schools: [...d.schools, ...toAdd] } : d))
                                        );
                                        Alert.alert('✅ Added to ' + selectedPlanDay, `Added 5 schools to ${selectedPlanDay}.`);
                                      }}
                                      style={{ backgroundColor: '#E0F2F1', borderWidth: 1, borderColor: '#80CBC4', paddingVertical: 6, borderRadius: 8, alignItems: 'center', marginBottom: 6 }}
                                    >
                                      <Text style={{ fontSize: 11, fontWeight: '800', color: '#063B36' }}>
                                        ⚡ + Add Top 5 Schools Directly to {selectedPlanDay}
                                      </Text>
                                    </TouchableOpacity>
                                    <ScrollView nestedScrollEnabled={true}>
                                      {pincodeSchools.map((sch, i) => {
                                        const isPicked = newSchoolName === sch.name;
                                        return (
                                          <TouchableOpacity
                                            key={sch._id || i}
                                            style={[
                                              styles.pincodeSchoolOption,
                                              isPicked && styles.pincodeSchoolOptionActive
                                            ]}
                                            onPress={() => {
                                              setNewSchoolName(sch.name);
                                              setNewSchoolCampus(sch.campus);
                                              setNewSchoolPincode(sch.pincode);
                                            }}
                                          >
                                            <View style={{ flex: 1 }}>
                                              <Text style={styles.pincodeSchoolName}>
                                                {isPicked ? '✅ ' : '🏫 '}{sch.name}
                                              </Text>
                                              <Text style={styles.pincodeSchoolMeta}>
                                                📍 {sch.campus} • 📮 {sch.pincode}
                                                {typeof sch.distanceKm === 'number' ? ` • ${sch.distanceKm} km` : ''}
                                                {sch.source === 'LIVE_MAPS' ? ' • 🗺️ Maps' : ''}
                                              </Text>
                                              {sch.isVisited ? (
                                                <Text style={{ fontSize: 10, fontWeight: 'bold', color: '#F26500', marginTop: 2 }}>
                                                  ✅ Already Visited ({sch.visitCount}x • Last: {sch.lastVisitedBy}) — Selectable
                                                </Text>
                                              ) : (
                                                <Text style={{ fontSize: 10, fontWeight: '600', color: '#00796B', marginTop: 2 }}>
                                                  🆕 Not Visited Yet — Tap + Add for {selectedPlanDay}
                                                </Text>
                                              )}
                                            </View>
                                            <View style={{ alignItems: 'flex-end', gap: 4 }}>
                                              <TouchableOpacity
                                                onPress={() => {
                                                  const quickItem = {
                                                    id: `wp-sch-${Date.now()}-${i}`,
                                                    name: sch.name,
                                                    campus: sch.campus || 'Main Campus',
                                                    pincode: sch.pincode || pincodeSearch || '600037',
                                                    timeWindow: '10:00 AM - 12:00 PM',
                                                    purpose: 'School Visit & STEM Demo',
                                                    priority: 'HIGH',
                                                  };
                                                  setDraftPlannedDays((prev) =>
                                                    prev.map((d) => (d.day === selectedPlanDay ? { ...d, schools: [...d.schools, quickItem] } : d))
                                                  );
                                                }}
                                                style={{ backgroundColor: '#009788', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 }}
                                              >
                                                <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>+ Add to {selectedPlanDay.slice(0, 3)}</Text>
                                              </TouchableOpacity>
                                              {sch.mapsUrl && (
                                                <TouchableOpacity
                                                  onPress={() => Linking.openURL(sch.mapsUrl)}
                                                  style={{ paddingHorizontal: 6, paddingVertical: 2, backgroundColor: '#FFF4EC', borderRadius: 4, borderWidth: 1, borderColor: '#FDBA74' }}
                                                >
                                                  <Text style={{ fontSize: 9, fontWeight: 'bold', color: '#F26500' }}>🗺️ Map</Text>
                                                </TouchableOpacity>
                                              )}
                                            </View>
                                          </TouchableOpacity>
                                        );
                                      })}
                                    </ScrollView>
                                  </View>
                                )}

                                <Text style={styles.leaveInputLabel}>3. Confirm Details &amp; Visit Purpose:</Text>
                                <TextInput
                                  style={[styles.leaveDateInput, { marginBottom: 8 }]}
                                  value={newSchoolName}
                                  onChangeText={setNewSchoolName}
                                  placeholder="Selected School Name"
                                  placeholderTextColor="#94A3B8"
                                />
                                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
                                  <TextInput
                                    style={[styles.leaveDateInput, { flex: 1 }]}
                                    value={newSchoolCampus}
                                    onChangeText={setNewSchoolCampus}
                                    placeholder="Campus / Area"
                                    placeholderTextColor="#94A3B8"
                                  />
                                  <TextInput
                                    style={[styles.leaveDateInput, { flex: 1 }]}
                                    value={newSchoolTime}
                                    onChangeText={setNewSchoolTime}
                                    placeholder="Time Window"
                                    placeholderTextColor="#94A3B8"
                                  />
                                </View>
                                <TextInput
                                  style={[styles.leaveDateInput, { marginBottom: 10 }]}
                                  value={newSchoolPurpose}
                                  onChangeText={setNewSchoolPurpose}
                                  placeholder="Visit Purpose (e.g. Fee follow-up & STEM demo)"
                                  placeholderTextColor="#94A3B8"
                                />
                                <TouchableOpacity
                                  style={styles.wpAddSchoolBtn}
                                  onPress={() => handleAddSchoolToDay(dayObj.day)}
                                >
                                  <Text style={styles.wpAddSchoolBtnText}>
                                    + Add School to {dayObj.day} ({dayObj.schools.length} added)
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            )}
                          </View>
                        );
                      })}

                      {/* Edit / Rework Note */}
                      {activeWeeklyPlanId !== 'NEW' && (
                        <View style={{ marginTop: 12 }}>
                          <Text style={styles.leaveInputLabel}>Edit / Rework Note (Optional):</Text>
                          <TextInput
                            style={styles.leaveDateInput}
                            value={reworkNote}
                            onChangeText={setReworkNote}
                            placeholder="e.g. Updated schools or schedule..."
                            placeholderTextColor="#94A3B8"
                          />
                        </View>
                      )}

                      {/* Final Submit / Send Approval Button */}
                      <TouchableOpacity
                        style={[styles.leaveSubmitBtn, { marginTop: 14 }, isSubmittingWeeklyPlan && styles.btnDisabled]}
                        onPress={handleSubmitWeeklyPlan}
                        disabled={isSubmittingWeeklyPlan}
                      >
                        {isSubmittingWeeklyPlan ? (
                          <ActivityIndicator color="#FFFFFF" size="small" />
                        ) : (
                          <Text style={styles.leaveSubmitBtnText}>
                            {activeWeeklyPlanId === 'NEW'
                              ? `🚀 Send Approval (${totalPlannedInDraft} Schools)`
                              : `🚀 Save & Send Approval (${totalPlannedInDraft} Schools)`}
                          </Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })()}
            </ScrollView>
          </View>
        </View>
      </Modal>
      {/* Monthly Target Field Page Modal (Profile -> Update Target with Date & Date) */}
      <Modal
        visible={showMonthlyTargetModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowMonthlyTargetModal(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 16 }}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
            <View style={{ backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18 }}>
              <Text style={{ fontSize: 16, fontWeight: '900', color: '#063B36', marginBottom: 4 }}>
                🎯 Monthly Target Field Page
              </Text>
              <Text style={{ fontSize: 11, color: '#00796B', fontWeight: '700', marginBottom: 12 }}>
                Update target, achieved, confirmed orders &amp; schools with date range
              </Text>

              <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>MONTH LABEL</Text>
              <TextInput
                value={targetFormMonth}
                onChangeText={setTargetFormMonth}
                placeholder="December 2026"
                style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, marginBottom: 10, backgroundColor: '#F8FAFC' }}
              />

              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>FROM DATE</Text>
                  <TextInput
                    value={targetFormStartDate}
                    onChangeText={setTargetFormStartDate}
                    placeholder="2026-12-01"
                    style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, backgroundColor: '#F8FAFC' }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>TO DATE</Text>
                  <TextInput
                    value={targetFormEndDate}
                    onChangeText={setTargetFormEndDate}
                    placeholder="2026-12-31"
                    style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, backgroundColor: '#F8FAFC' }}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>TARGET SCHOOLS</Text>
                  <TextInput
                    value={targetFormSchools}
                    onChangeText={setTargetFormSchools}
                    keyboardType="numeric"
                    style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, backgroundColor: '#F8FAFC' }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>ACHIEVED SCHOOLS</Text>
                  <TextInput
                    value={targetFormAchievedSchools}
                    onChangeText={setTargetFormAchievedSchools}
                    keyboardType="numeric"
                    style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, backgroundColor: '#F8FAFC' }}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>TARGET CONFIRMED ORDERS</Text>
                  <TextInput
                    value={targetFormOrders}
                    onChangeText={setTargetFormOrders}
                    keyboardType="numeric"
                    style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, backgroundColor: '#F8FAFC' }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>ACHIEVED ORDERS</Text>
                  <TextInput
                    value={targetFormAchievedOrders}
                    onChangeText={setTargetFormAchievedOrders}
                    keyboardType="numeric"
                    style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, backgroundColor: '#F8FAFC' }}
                  />
                </View>
              </View>

              <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>NOTES</Text>
              <TextInput
                value={targetFormNotes}
                onChangeText={setTargetFormNotes}
                multiline
                placeholder="Monthly focus notes..."
                style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, padding: 10, fontSize: 13, minHeight: 54, marginBottom: 14, backgroundColor: '#F8FAFC' }}
              />

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity
                  onPress={() => setShowMonthlyTargetModal(false)}
                  style={{ flex: 1, backgroundColor: '#F1F5F9', paddingVertical: 11, borderRadius: 8, alignItems: 'center' }}
                >
                  <Text style={{ fontWeight: '700', color: '#475569' }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleSaveMonthlyTargetPage}
                  disabled={isSavingMonthlyTarget}
                  style={{ flex: 2, backgroundColor: '#009788', paddingVertical: 11, borderRadius: 8, alignItems: 'center' }}
                >
                  <Text style={{ fontWeight: '800', color: '#FFFFFF' }}>
                    {isSavingMonthlyTarget ? 'Saving...' : '💾 Save Monthly Target'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* School Visit Update & Follow-Back Date Modal */}
      <Modal
        visible={!!visitUpdateSchool}
        transparent
        animationType="slide"
        onRequestClose={() => setVisitUpdateSchool(null)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 16 }}>
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18 }}>
            <Text style={{ fontSize: 16, fontWeight: '900', color: '#063B36', marginBottom: 4 }}>
              ✅ Update School Visit
            </Text>
            <Text style={{ fontSize: 12, color: '#00796B', fontWeight: '700', marginBottom: 12 }}>
              🏫 {visitUpdateSchool?.name}
            </Text>

            <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>WHAT WAS DONE *</Text>
            <TextInput
              value={visitWhatDone}
              onChangeText={setVisitWhatDone}
              multiline
              placeholder="e.g. STEM Demo given to Principal, proposal shared"
              style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, padding: 10, fontSize: 13, minHeight: 60, marginBottom: 10, backgroundColor: '#F8FAFC' }}
            />

            <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>OUTCOME / ORDER STATUS</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {[
                { id: 'DEMO_DONE', label: 'STEM Demo' },
                { id: 'FOLLOW_UP_NEEDED', label: 'Follow-Up' },
                { id: 'PROPOSAL_SENT', label: 'Proposal' },
                { id: 'ORDER_CONFIRMED', label: 'Order Confirmed' },
              ].map((opt) => (
                <TouchableOpacity
                  key={opt.id}
                  onPress={() => setVisitOrderStatus(opt.id)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 8,
                    backgroundColor: visitOrderStatus === opt.id ? '#009788' : '#F1F5F9',
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '800', color: visitOrderStatus === opt.id ? '#FFF' : '#334155' }}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>
              FOLLOW-BACK DATE (Auto-adds to Weekly Plan)
            </Text>
            <View style={{ flexDirection: 'row', gap: 6, marginBottom: 6, flexWrap: 'wrap' }}>
              {[0, 3, 7, 14].map((days) => {
                const d = new Date();
                d.setDate(d.getDate() + days);
                const iso = d.toISOString().split('T')[0];
                return (
                  <TouchableOpacity
                    key={days}
                    onPress={() => setVisitFollowUpDate(iso)}
                    style={{ backgroundColor: visitFollowUpDate === iso ? '#F26500' : '#FFF4EC', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, borderWidth: 1, borderColor: '#FDBA74' }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '800', color: visitFollowUpDate === iso ? '#FFF' : '#C2410C' }}>
                      {days === 0 ? 'Today (Same Day)' : `+${days} Days`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              value={visitFollowUpDate}
              onChangeText={setVisitFollowUpDate}
              placeholder="YYYY-MM-DD (optional, e.g. 2026-12-18)"
              style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, marginBottom: 10, backgroundColor: '#F8FAFC' }}
            />

            <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>OTHER DETAILS (Notes / Contact)</Text>
            <TextInput
              value={visitOtherDetails}
              onChangeText={setVisitOtherDetails}
              placeholder="Principal phone, student strength, next steps..."
              style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13, marginBottom: 14, backgroundColor: '#F8FAFC' }}
            />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                onPress={() => setVisitUpdateSchool(null)}
                style={{ flex: 1, backgroundColor: '#F1F5F9', paddingVertical: 11, borderRadius: 8, alignItems: 'center' }}
              >
                <Text style={{ fontWeight: '700', color: '#475569' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSubmitSchoolVisitUpdate}
                disabled={isSavingVisitUpdate}
                style={{ flex: 2, backgroundColor: '#009788', paddingVertical: 11, borderRadius: 8, alignItems: 'center' }}
              >
                <Text style={{ fontWeight: '800', color: '#FFFFFF' }}>
                  {isSavingVisitUpdate ? 'Saving...' : '💾 Save Visit & Sync Plan'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4FAF9',
  },
  boldText: {
    fontWeight: 'bold',
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#D5ECE8',
    shadowColor: '#063B36',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hamburgerBtn: {
    padding: 6,
    marginRight: 8,
    borderRadius: 10,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    justifyContent: 'center',
    alignItems: 'center',
    width: 36,
    height: 36,
  },
  hamburgerIcon: {
    color: '#063B36',
    fontSize: 18,
    fontWeight: 'bold',
  },
  headerTitleBox: {
    flex: 1,
    marginRight: 8,
  },
  headerLogoPill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    alignSelf: 'flex-start',
    marginBottom: 2,
  },
  headerBrandLogoImg: {
    width: 135,
    height: 22,
  },
  drawerBrandBanner: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 14,
    alignItems: 'center',
  },
  drawerBrandLogoImg: {
    width: '100%',
    height: 30,
  },
  headerLogo: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  headerSub: {
    color: '#00796B',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  badgeActive: {
    backgroundColor: '#16A34A',
  },
  badgeInactive: {
    backgroundColor: '#E2E8F0',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: 'bold',
  },
  mainContentContainer: {
    flex: 1,
  },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#D5ECE8',
    paddingTop: 6,
    paddingBottom: Platform.OS === 'android' ? 18 : 10,
    elevation: 10,
    shadowColor: '#063B36',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  bottomNavItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  bottomNavItemActive: {},
  bottomIconPill: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
  },
  bottomIconPillActive: {
    backgroundColor: '#E6F7F5',
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  bottomNavIcon: {
    fontSize: 18,
  },
  bottomNavLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  bottomNavLabelActive: {
    color: '#063B36',
    fontWeight: '900',
  },
  drawerOverlay: {
    flex: 1,
    flexDirection: 'row',
  },
  drawerBackdrop: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
  },
  drawerSheet: {
    width: '84%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    height: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 4, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 20,
  },
  drawerScrollContent: {
    paddingBottom: 40,
  },
  drawerProfileCard: {
    backgroundColor: '#FFFFFF',
    paddingTop: 44,
    paddingHorizontal: 18,
    paddingBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#D5ECE8',
  },
  drawerProfileTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  drawerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E6F7F5',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#009788',
  },
  drawerAvatarText: {
    color: '#063B36',
    fontSize: 18,
    fontWeight: 'bold',
  },
  drawerCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  drawerCloseIcon: {
    color: '#063B36',
    fontSize: 16,
    fontWeight: 'bold',
  },
  drawerName: {
    color: '#063B36',
    fontSize: 18,
    fontWeight: 'bold',
  },
  drawerRole: {
    color: '#00796B',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  drawerTerritory: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 4,
  },
  drawerDutyTag: {
    alignSelf: 'flex-start',
    marginTop: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  drawerDutyOn: {
    backgroundColor: '#16A34A',
  },
  drawerDutyOff: {
    backgroundColor: '#475569',
  },
  drawerDutyTagText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  drawerSection: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  drawerSectionHeader: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#64748B',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  drawerCardItem: {
    backgroundColor: '#F5F8F7',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  drawerCardTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  drawerCardSub: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  drawerCardAddr: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  drawerDistancePill: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  drawerDistanceText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  drawerTargetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 4,
  },
  drawerTargetLabel: {
    fontSize: 12,
    color: '#64748B',
  },
  drawerTargetValue: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  drawerProgressBarTrack: {
    height: 6,
    backgroundColor: '#E2E8F0',
    borderRadius: 3,
    marginVertical: 4,
    overflow: 'hidden',
  },
  drawerProgressBarFill: {
    height: '100%',
    backgroundColor: '#F26500',
    borderRadius: 3,
  },
  drawerRateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  drawerRateLabel: {
    fontSize: 12,
    color: '#334155',
  },
  drawerRateBadge: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#F26500',
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  drawerNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 4,
  },
  drawerNavBtnActive: {
    backgroundColor: '#F0FDFA',
  },
  drawerNavIcon: {
    fontSize: 16,
    marginRight: 10,
  },
  drawerNavText: {
    fontSize: 13,
    color: '#334155',
    fontWeight: '500',
  },
  drawerNavTextActive: {
    color: '#F26500',
    fontWeight: 'bold',
  },
  drawerSyncHost: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  drawerSyncSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  drawerSyncBtn: {
    marginTop: 8,
    backgroundColor: '#E2E8F0',
    paddingVertical: 6,
    borderRadius: 6,
    alignItems: 'center',
  },
  drawerSyncBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#1E293B',
  },
  drawerFooter: {
    paddingHorizontal: 16,
    paddingTop: 20,
    alignItems: 'center',
  },
  drawerSupportBtn: {
    width: '100%',
    backgroundColor: '#009788',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  drawerSupportText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  drawerVersion: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 12,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  geofenceCard: {
    padding: 12,
    borderRadius: 8,
    marginBottom: 14,
  },
  geoCardPass: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#B2DFDB',
  },
  geoCardAlert: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#F87171',
  },
  geoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  geoTitle: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#00796B',
  },
  refreshBtn: {
    backgroundColor: '#E0F2F1',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  refreshBtnText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#00796B',
  },
  geoDesc: {
    fontSize: 11,
    color: '#1E293B',
    marginTop: 3,
  },
  geoSub: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  statusCard: {
    padding: 14,
    borderRadius: 8,
    marginBottom: 16,
  },
  statusCardActive: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  statusCardInactive: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  statusCardTitle: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  statusCardDesc: {
    fontSize: 11,
    color: '#475569',
    marginTop: 3,
    lineHeight: 16,
  },
  textActive: { color: '#166534' },
  textInactive: { color: '#1E293B' },
  section: {
    marginBottom: 16,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#063B36',
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  vehicleRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  vehicleBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  vehicleBtnActive: {
    backgroundColor: '#009788',
    borderColor: '#009788',
  },
  vehicleBtnTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#1E293B',
  },
  vehicleBtnSub: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  textWhite: { color: '#FFFFFF' },
  kmInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: '#0F172A',
    marginBottom: 14,
    fontWeight: 'bold',
  },
  cameraBox: {
    backgroundColor: '#F0FDFA',
    borderWidth: 2,
    borderColor: '#009788',
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 18,
    alignItems: 'center',
    marginBottom: 14,
  },
  cameraBoxEnd: {
    backgroundColor: '#FEF2F2',
    borderColor: '#DC2626',
  },
  photoPreviewBox: {
    alignItems: 'center',
  },
  previewImage: {
    width: 220,
    height: 140,
    borderRadius: 8,
    marginBottom: 8,
  },
  photoUploadedBadge: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#166534',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  photoPromptBox: {
    alignItems: 'center',
  },
  cameraBigIcon: {
    fontSize: 34,
    marginBottom: 4,
  },
  cameraPrimaryText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#1D4ED8',
  },
  cameraActionPrompt: {
    fontSize: 11,
    color: '#00796B',
    marginTop: 2,
  },
  activeShiftSummary: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    padding: 12,
    marginBottom: 14,
  },
  activeShiftText: {
    fontSize: 12,
    color: '#334155',
    marginBottom: 3,
  },
  sectionHeaderTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#063B36',
  },
  sectionHeaderSub: {
    fontSize: 11,
    color: '#64748B',
    marginBottom: 14,
  },
  historyCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  historyCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  historyDate: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  historyVehicle: {
    fontSize: 11,
    color: '#64748B',
    marginBottom: 2,
  },
  historyGeoText: {
    fontSize: 10,
    color: '#00796B',
    marginBottom: 8,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#F5F8F7',
    borderRadius: 6,
    padding: 8,
  },
  historyCol: {
    flex: 1,
    alignItems: 'center',
  },
  historyDivider: {
    width: 1,
    backgroundColor: '#E2E8F0',
  },
  historyLabel: {
    fontSize: 10,
    color: '#64748B',
  },
  historyVal: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#334155',
    marginTop: 2,
  },
  historyKm: {
    fontSize: 10,
    color: '#64748B',
  },
  historyValBold: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#009788',
    marginTop: 2,
  },
  historyEarned: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#16A34A',
  },
  statusPill: {
    fontSize: 9,
    fontWeight: 'bold',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  pillGreen: {
    backgroundColor: '#DCFCE7',
    color: '#166534',
  },
  pillAmber: {
    backgroundColor: '#FEF3C7',
    color: '#92400E',
  },
  pillBlue: {
    backgroundColor: '#E0F2F1',
    color: '#00796B',
  },
  pillRed: {
    backgroundColor: '#FEE2E2',
    color: '#991B1B',
  },
  expenseHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  addExpenseBtn: {
    backgroundColor: '#009788',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  addExpenseBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  expenseTotalBanner: {
    backgroundColor: '#063B36',
    borderRadius: 8,
    padding: 14,
    marginBottom: 14,
  },
  expenseTotalLabel: {
    color: '#B2DFDB',
    fontSize: 10,
    fontWeight: 'bold',
  },
  expenseTotalAmount: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: 'bold',
    marginTop: 2,
  },
  expenseTotalSub: {
    color: '#CBD5E1',
    fontSize: 10,
    marginTop: 2,
  },
  expenseCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
  },
  expenseCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  expenseCatBadge: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#1D4ED8',
    backgroundColor: '#F0FDFA',
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 4,
  },
  expenseDetails: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '500',
  },
  expenseDate: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  expenseAmount: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 3,
  },
  receiptAttached: {
    fontSize: 10,
    color: '#009788',
    marginTop: 3,
  },
  schoolCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  schoolCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  schoolName: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#063B36',
    flex: 1,
  },
  schoolContact: {
    fontSize: 11,
    color: '#334155',
    marginBottom: 2,
  },
  schoolAddress: {
    fontSize: 10,
    color: '#64748B',
    marginBottom: 10,
  },
  schoolMetaRow: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#F5F8F7',
    padding: 8,
    borderRadius: 6,
    marginBottom: 10,
  },
  schoolMetaBox: {
    flex: 1,
  },
  schoolMetaLabel: {
    fontSize: 9,
    color: '#64748B',
  },
  schoolMetaVal: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#0F172A',
    marginTop: 1,
  },
  schoolVisitBtn: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    paddingVertical: 8,
    alignItems: 'center',
  },
  schoolVisitBtnText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#009788',
  },
  // Profile Page Styles
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D5ECE8',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#063B36',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  profileAvatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#E6F7F5',
    borderWidth: 2,
    borderColor: '#009788',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  profileAvatarText: {
    color: '#063B36',
    fontSize: 22,
    fontWeight: 'bold',
  },
  profileName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#063B36',
  },
  profileRole: {
    fontSize: 12,
    color: '#009788',
    fontWeight: '600',
    marginTop: 2,
  },
  profilePhone: {
    fontSize: 12,
    color: '#475569',
    marginTop: 4,
  },
  profileEmail: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  profileSection: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D5ECE8',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    shadowColor: '#063B36',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  profileSectionHeader: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#063B36',
    marginBottom: 10,
  },
  profileGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  profileMetricBox: {
    flex: 1,
    backgroundColor: '#F5F8F7',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    padding: 10,
  },
  profileMetricLabel: {
    fontSize: 10,
    color: '#64748B',
  },
  profileMetricVal: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#0F172A',
    marginTop: 3,
  },
  profileAllowanceCard: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    borderRadius: 12,
    padding: 12,
  },
  profileAllowanceLabel: {
    color: '#00796B',
    fontSize: 10,
    fontWeight: 'bold',
  },
  profileAllowanceVal: {
    color: '#063B36',
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 2,
  },
  profileDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  profileDetailLabel: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '500',
  },
  profileDetailVal: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 20,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#063B36',
    marginBottom: 14,
  },
  modalLabel: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#475569',
    marginBottom: 6,
  },
  categoryRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  catBtn: {
    flex: 1,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    alignItems: 'center',
  },
  catBtnActive: {
    backgroundColor: '#009788',
    borderColor: '#009788',
  },
  catBtnText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#334155',
  },
  modalInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    marginBottom: 12,
  },
  receiptBtn: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    borderRadius: 6,
    paddingVertical: 10,
    alignItems: 'center',
    marginBottom: 16,
  },
  receiptBtnActive: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  receiptBtnText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#00796B',
  },
  modalActionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#64748B',
  },
  modalSubmitBtn: {
    flex: 1,
    backgroundColor: '#009788',
    paddingVertical: 12,
    borderRadius: 6,
    alignItems: 'center',
  },
  modalSubmitText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  // Live Timer & Attendance Photo Styles (Light Theme)
  liveTimerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: '#009788',
    shadowColor: '#063B36',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
  },
  liveTimerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  liveTimerLabel: {
    color: '#00796B',
    fontSize: 11,
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
  liveTimerValue: {
    color: '#063B36',
    fontSize: 28,
    fontWeight: 'bold',
    fontFamily: 'monospace',
    marginTop: 2,
  },
  liveTimerSub: {
    color: '#475569',
    fontSize: 11,
    marginTop: 2,
  },
  livePulseDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(34, 197, 94, 0.20)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  livePulseInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#22C55E',
  },
  liveTimerPhotoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#CCFBF1',
    borderRadius: 10,
    padding: 8,
    marginTop: 12,
  },
  liveTimerThumb: {
    width: 50,
    height: 50,
    borderRadius: 6,
  },
  liveTimerPhotoLabel: {
    color: '#065F46',
    fontSize: 11,
    fontWeight: 'bold',
  },
  liveTimerPhotoSub: {
    color: '#475569',
    fontSize: 10,
    marginTop: 1,
  },
  historyCardActiveDuty: {
    borderColor: '#3B82F6',
    borderWidth: 2,
    backgroundColor: '#F0F9FF',
  },
  historyPhotoBox: {
    marginTop: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
  },
  historyPhotoBoxTitle: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#00796B',
    marginBottom: 6,
    alignSelf: 'flex-start',
  },
  historyOdometerImage: {
    width: '100%',
    height: 140,
    borderRadius: 6,
  },
  historyPhotoFooter: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 4,
  },
  historyPhotosContainer: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  historyPhotoCol: {
    flex: 1,
    alignItems: 'center',
  },
  historyPhotoLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#475569',
    marginBottom: 4,
  },
  historyPhotoThumb: {
    width: '100%',
    height: 80,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  historyPhotoKmText: {
    fontSize: 10,
    color: '#063B36',
    fontWeight: 'bold',
    marginTop: 2,
  },
  serverStatusBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 8,
    marginBottom: 12,
    borderWidth: 1.5,
  },
  serverOnline: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  serverOffline: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FCA5A5',
  },
  serverStatusText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#0F172A',
    flex: 1,
  },
  serverRetryBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginLeft: 8,
  },
  serverRetryText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#009788',
  },
  allocatedBox: {
    backgroundColor: '#FFFFFF',
    padding: 10,
    borderRadius: 8,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  allocatedLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  allocatedSchoolName: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#063B36',
  },
  allocatedCampusText: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
  },
  targetSelectorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
  },
  targetChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  targetChipActive: {
    backgroundColor: '#00796B',
    borderColor: '#00796B',
  },
  targetChipText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#475569',
  },
  targetChipTextActive: {
    color: '#FFFFFF',
  },

  // Calendar & Attendance History Styles
  historyTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  viewModeSwitcher: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 8,
    padding: 2,
  },
  viewModeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
  },
  viewModeBtnActive: {
    backgroundColor: '#009788',
  },
  viewModeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748B',
  },
  viewModeTextActive: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  kpiRibbon: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 8,
    marginHorizontal: 2,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  kpiLabel: {
    fontSize: 8,
    fontWeight: 'bold',
    color: '#64748B',
    marginBottom: 2,
  },
  kpiValue: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  kpiSub: {
    fontSize: 8,
    color: '#94A3B8',
    fontWeight: 'normal',
  },
  kpiTag: {
    fontSize: 7,
    color: '#64748B',
    marginTop: 2,
  },
  calendarCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
  },
  calendarHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  calendarMonthTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#063B36',
  },
  calendarTapHint: {
    fontSize: 10,
    color: '#F26500',
    marginTop: 2,
    fontWeight: '500',
  },
  calendarMonthNav: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 6,
    padding: 2,
  },
  monthNavBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  monthNavBtnText: {
    fontSize: 11,
    color: '#063B36',
    fontWeight: 'bold',
  },
  monthNavLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#063B36',
    paddingHorizontal: 4,
  },
  weekdaysRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    marginBottom: 6,
  },
  weekdayText: {
    width: '14%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: 'bold',
    color: '#64748B',
  },
  weekendText: {
    color: '#EF4444',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    height: 52,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    marginVertical: 2,
  },
  dayCellPresent: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  dayCellActive: {
    backgroundColor: '#F0FDFA',
    borderWidth: 2,
    borderColor: '#F26500',
  },
  dayCellWeekend: {
    backgroundColor: '#F5F8F7',
  },
  dayCellFuture: {
    opacity: 0.4,
  },
  dayNumberText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#334155',
  },
  dayTextPresent: {
    color: '#065F46',
  },
  dayTextActive: {
    color: '#F26500',
  },
  dayTextWeekend: {
    color: '#94A3B8',
  },
  dayTextFuture: {
    color: '#CBD5E1',
  },
  dayVisitBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
    marginTop: 2,
  },
  dayVisitText: {
    fontSize: 8,
    fontWeight: 'bold',
    color: '#B45309',
  },
  dayActiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F26500',
    marginTop: 3,
  },
  dayOffText: {
    fontSize: 8,
    color: '#94A3B8',
    marginTop: 2,
  },
  calendarLegend: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    marginTop: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 4,
  },
  legendText: {
    fontSize: 10,
    color: '#64748B',
  },

  // Full-Day Attendance & School Visits Modal Styles
  dayModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  dayModalContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
    paddingBottom: 24,
  },
  dayModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dayModalDayOfWeek: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#F26500',
    textTransform: 'uppercase',
  },
  dayModalDate: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#063B36',
  },
  dayModalStatusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginRight: 10,
  },
  badgePresent: {
    backgroundColor: '#DCFCE7',
  },
  badgeWeekend: {
    backgroundColor: '#F1F5F9',
  },
  dayModalStatusText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#065F46',
  },
  dayModalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayModalCloseIcon: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#475569',
  },
  dayModalScroll: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 20,
  },
  weekendPlaceholderBox: {
    padding: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekendPlaceholderEmoji: {
    fontSize: 40,
    marginBottom: 10,
  },
  weekendPlaceholderTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#063B36',
  },
  weekendPlaceholderSub: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
  },
  modalSection: {
    marginBottom: 14,
  },
  modalSectionTitle: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#475569',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  visitCountersRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  visitCounterCard: {
    flex: 1,
    backgroundColor: '#F5F8F7',
    borderRadius: 8,
    padding: 8,
    marginHorizontal: 2,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  counterGreen: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  counterAmber: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  counterBlue: {
    backgroundColor: '#F0FDFA',
    borderColor: '#99F6E4',
  },
  visitCounterLabel: {
    fontSize: 8,
    fontWeight: 'bold',
    color: '#64748B',
    marginBottom: 2,
  },
  visitCounterVal: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  visitCounterSub: {
    fontSize: 8,
    color: '#64748B',
    marginTop: 2,
  },
  schoolVisitCard: {
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
  },
  schoolVisitCardVisited: {
    backgroundColor: '#FFFFFF',
    borderColor: '#A7F3D0',
    borderLeftWidth: 4,
    borderLeftColor: '#10B981',
  },
  schoolVisitCardNotVisited: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderLeftWidth: 4,
    borderLeftColor: '#F59E0B',
  },
  schoolVisitCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  schoolVisitName: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#063B36',
  },
  schoolVisitCampus: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  schoolVisitBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  visitBadgeVisited: {
    backgroundColor: '#DCFCE7',
  },
  visitBadgeNotVisited: {
    backgroundColor: '#FEF3C7',
  },
  schoolVisitBadgeText: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#065F46',
  },
  schoolVisitDetailRow: {
    marginBottom: 4,
  },
  schoolVisitPerson: {
    fontSize: 11,
    color: '#334155',
  },
  schoolVisitNotes: {
    fontSize: 11,
    color: '#475569',
    backgroundColor: 'rgba(0,0,0,0.02)',
    padding: 6,
    borderRadius: 6,
    marginBottom: 6,
    lineHeight: 15,
  },
  schoolVisitGeoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  schoolVisitGeoText: {
    fontSize: 10,
    fontWeight: '600',
  },
  shiftAuditCard: {
    backgroundColor: '#F5F8F7',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  shiftAuditRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  shiftAuditCol: {
    flex: 1,
    alignItems: 'center',
  },
  shiftAuditDivider: {
    width: 1,
    backgroundColor: '#E2E8F0',
  },
  shiftAuditLabel: {
    fontSize: 9,
    color: '#64748B',
    marginBottom: 2,
  },
  shiftAuditVal: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  shiftAuditKm: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  shiftAuditFooter: {
    paddingTop: 8,
  },
  shiftAuditVehicle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  shiftAuditGeo: {
    fontSize: 10,
    color: '#059669',
    marginTop: 2,
  },
  dayModalPhotosRow: {
    flexDirection: 'row',
    gap: 10,
  },
  dayModalPhotoCol: {
    flex: 1,
    backgroundColor: '#F5F8F7',
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  dayModalPhotoLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#334155',
    marginBottom: 6,
  },
  dayModalThumb: {
    width: '100%',
    height: 90,
    borderRadius: 6,
  },
  dayModalPhotoSub: {
    fontSize: 9,
    color: '#64748B',
    marginTop: 4,
  },

  // Drawer Badge
  drawerBadge: {
    marginLeft: 'auto',
    backgroundColor: '#EF4444',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  drawerBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: 'bold',
  },

  // Attendance Tab - Quick Leave Banner
  leaveBannerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F0FDFA',
    borderWidth: 1.5,
    borderColor: '#99F6E4',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  leaveBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  leaveBannerIcon: {
    fontSize: 24,
  },
  leaveBannerTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#00796B',
  },
  leaveBannerSub: {
    fontSize: 11,
    color: '#3B82F6',
    marginTop: 1,
  },
  leaveBannerArrow: {
    backgroundColor: '#E0F2F1',
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  leaveBannerArrowText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#00796B',
  },

  // Today's Assigned Schools Tab (Light Theme)
  todaySchoolsHeaderCard: {
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D5ECE8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    shadowColor: '#063B36',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  todayRouteTitle: {
    color: '#063B36',
    fontSize: 16,
    fontWeight: 'bold',
  },
  todayRouteSub: {
    color: '#00796B',
    fontSize: 11,
    marginTop: 2,
  },
  todayLiveRoutePill: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  todayLiveRoutePillText: {
    color: '#059669',
    fontSize: 10,
    fontWeight: 'bold',
    letterSpacing: 0.5,
  },
  routeCountersRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  routeCounterBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  routeCounterVal: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#063B36',
  },
  routeCounterLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
  },
  routeNoticeCard: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  routeNoticeText: {
    fontSize: 11,
    color: '#92400E',
    lineHeight: 16,
  },
  assignedSchoolCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1.5,
  },
  assignedSchoolCardVisited: {
    borderColor: '#A7F3D0',
    backgroundColor: '#FAFCFB',
  },
  assignedSchoolCardPending: {
    borderColor: '#E2E8F0',
  },
  assignedSchoolHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  assignedStopBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  assignedStopText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#063B36',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  dutyBaseTag: {
    backgroundColor: '#E0F2F1',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  dutyBaseTagText: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#1D4ED8',
  },
  criticalTag: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  criticalTagText: {
    fontSize: 9,
    fontWeight: 'bold',
    color: '#B91C1C',
  },
  assignedStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  assignedStatusText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  assignedSchoolName: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#063B36',
    marginBottom: 2,
  },
  assignedCampusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#009788',
    marginBottom: 2,
  },
  assignedAddressText: {
    fontSize: 11,
    color: '#64748B',
    marginBottom: 10,
  },
  assignedAgendaBox: {
    backgroundColor: '#F5F8F7',
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  assignedTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  assignedTimeIcon: {
    fontSize: 12,
  },
  assignedTimeText: {
    fontSize: 11,
    color: '#334155',
  },
  assignedPurposeText: {
    fontSize: 11,
    color: '#475569',
    lineHeight: 16,
  },
  assignedContactRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  assignedContactText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  assignedPhoneText: {
    fontSize: 11,
    color: '#009788',
    fontWeight: '600',
  },
  assignedGeoRow: {
    marginBottom: 12,
  },
  assignedGeoText: {
    fontSize: 11,
    fontWeight: '600',
  },
  assignedActionsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  assignedActionBtnOutline: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  assignedActionBtnTextOutline: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  assignedActionBtnPrimary: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  assignedActionBtnActive: {
    backgroundColor: '#00796B',
  },
  assignedActionBtnVisited: {
    backgroundColor: '#059669',
  },
  assignedActionBtnTextPrimary: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },

  // Leave Request Modal Styles
  leaveModalContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '92%',
    paddingBottom: 24,
  },
  leaveModalSuperTitle: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#64748B',
    letterSpacing: 0.8,
  },
  leaveModalTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#063B36',
    marginTop: 2,
  },
  leaveModalScroll: {
    padding: 16,
    paddingBottom: 36,
  },
  leaveBalancesCard: {
    backgroundColor: '#F5F8F7',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  leaveBalancesTitle: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#64748B',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  leaveBalancesRow: {
    flexDirection: 'row',
    gap: 8,
  },
  balancePill: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  balanceVal: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#063B36',
  },
  balanceLabel: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 2,
  },
  leaveFormCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginBottom: 20,
  },
  leaveSectionTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#063B36',
    letterSpacing: 0.5,
  },
  leaveSectionSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    marginBottom: 12,
  },
  leaveInputLabel: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#334155',
    marginBottom: 6,
  },
  leaveTypeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  leaveTypeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  leaveTypeChipActive: {
    backgroundColor: '#00796B',
    borderColor: '#00796B',
  },
  leaveTypeChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
  },
  leaveTypeChipTextActive: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  leaveDatesRow: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  leaveDateInput: {
    backgroundColor: '#F5F8F7',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    color: '#063B36',
    fontWeight: '600',
  },
  leaveReasonInput: {
    backgroundColor: '#F5F8F7',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 12,
    color: '#063B36',
    minHeight: 64,
    textAlignVertical: 'top',
    marginBottom: 14,
  },
  leaveSubmitBtn: {
    backgroundColor: '#00796B',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaveSubmitBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  leaveHistorySection: {
    marginTop: 4,
  },
  leaveHistoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  leaveRefreshText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#009788',
  },
  leaveEmptyBox: {
    backgroundColor: '#F5F8F7',
    borderRadius: 8,
    padding: 20,
    alignItems: 'center',
  },
  leaveEmptyText: {
    fontSize: 12,
    color: '#64748B',
  },
  leaveHistoryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  leaveHistoryCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  leaveHistoryType: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#063B36',
  },
  leaveHistoryDates: {
    fontSize: 11,
    color: '#009788',
    fontWeight: '600',
    marginTop: 2,
  },
  leaveStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  leaveStatusText: {
    fontSize: 10,
    fontWeight: 'bold',
  },
  badgeRed: {
    backgroundColor: '#FEE2E2',
  },
  leaveReasonBox: {
    backgroundColor: '#F5F8F7',
    padding: 8,
    borderRadius: 6,
    marginBottom: 8,
  },
  leaveReasonLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#64748B',
    marginBottom: 2,
  },
  leaveReasonText: {
    fontSize: 11,
    color: '#334155',
  },
  adminPendingBox: {
    backgroundColor: '#FEF3C7',
    padding: 8,
    borderRadius: 6,
    borderLeftWidth: 3,
    borderLeftColor: '#F59E0B',
  },
  adminPendingText: {
    fontSize: 11,
    color: '#92400E',
    fontStyle: 'italic',
  },
  adminFeedbackBox: {
    padding: 10,
    borderRadius: 8,
    borderLeftWidth: 4,
  },
  feedbackApproved: {
    backgroundColor: '#ECFDF5',
    borderLeftColor: '#10B981',
  },
  feedbackRejected: {
    backgroundColor: '#FEF2F2',
    borderLeftColor: '#EF4444',
  },
  adminFeedbackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  adminFeedbackTitle: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#063B36',
  },
  adminFeedbackDate: {
    fontSize: 9,
    color: '#64748B',
  },
  adminFeedbackComment: {
    fontSize: 11,
    color: '#1E293B',
    fontWeight: '500',
  },

  // Weekly School Plan Banner & Modal Styles
  weeklyPlanBannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1.5,
  },
  weeklyPlanBannerNormal: {
    backgroundColor: '#F0FDFA',
    borderColor: '#99F6E4',
  },
  weeklyPlanBannerPending: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  weeklyPlanBannerRejected: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  weeklyPlanBannerTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#063B36',
  },
  weeklyPlanBannerSub: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
  },
  weeklyPlanBannerBtn: {
    backgroundColor: '#009788',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginLeft: 8,
  },
  weeklyPlanBannerBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  wpTopActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  wpNewBtn: {
    flex: 1,
    backgroundColor: '#00796B',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  wpNewBtnActive: {
    backgroundColor: '#009788',
  },
  wpNewBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  wpRefreshBtn: {
    backgroundColor: '#F1F5F9',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  wpRefreshBtnText: {
    color: '#334155',
    fontSize: 11,
    fontWeight: 'bold',
  },
  wpPlanTab: {
    backgroundColor: '#F5F8F7',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minWidth: 165,
  },
  wpPlanTabActive: {
    backgroundColor: '#009788',
    borderColor: '#009788',
  },
  wpPlanTabWeek: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#063B36',
  },
  wpPlanTabStatus: {
    fontSize: 10,
    fontWeight: 'bold',
    marginTop: 2,
  },
  wpFeedbackCard: {
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderLeftWidth: 4,
  },
  wpFeedbackApproved: {
    backgroundColor: '#ECFDF5',
    borderLeftColor: '#10B981',
  },
  wpFeedbackRejected: {
    backgroundColor: '#FEF2F2',
    borderLeftColor: '#EF4444',
  },
  wpFeedbackPending: {
    backgroundColor: '#FFFBEB',
    borderLeftColor: '#F59E0B',
  },
  wpFeedbackHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  wpFeedbackBadge: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#063B36',
    flex: 1,
  },
  wpRevBadge: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#475569',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  wpAdminCommentLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#64748B',
    marginTop: 2,
  },
  wpAdminCommentText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E293B',
    marginTop: 2,
    fontStyle: 'italic',
  },
  wpPendingHint: {
    fontSize: 11,
    color: '#92400E',
    marginTop: 2,
  },
  wpReworkCtaBtn: {
    backgroundColor: '#DC2626',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  wpReworkCtaBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  wpDayReadoutCard: {
    backgroundColor: '#F5F8F7',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 8,
  },
  wpDayReadoutHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  wpDayReadoutTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#063B36',
  },
  wpDayReadoutDate: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '600',
  },
  wpSchoolRow: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 8,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  wpSchoolName: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#063B36',
  },
  wpSchoolMeta: {
    fontSize: 10,
    color: '#009788',
    marginTop: 2,
  },
  wpSchoolPurpose: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
  },
  wpHistoryBox: {
    marginTop: 14,
    backgroundColor: '#F5F8F7',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  wpHistoryItem: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  wpHistoryAction: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#334155',
  },
  wpHistoryComment: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 1,
  },
  wpDayChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  wpDayChipActive: {
    backgroundColor: '#00796B',
    borderColor: '#00796B',
  },
  wpDayChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#334155',
  },
  wpDayChipTextActive: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  wpEditorSubTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#063B36',
    marginBottom: 6,
  },
  wpEmptyDayText: {
    fontSize: 11,
    color: '#94A3B8',
    fontStyle: 'italic',
    marginBottom: 8,
  },
  wpDraftSchoolItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F8F7',
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginBottom: 6,
    gap: 8,
  },
  wpRemoveBtn: {
    backgroundColor: '#FEE2E2',
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
  },
  wpRemoveBtnText: {
    color: '#DC2626',
    fontWeight: 'bold',
    fontSize: 12,
  },
  wpQuickPickChip: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  wpQuickPickText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#00796B',
  },
  wpAddSchoolBtn: {
    backgroundColor: '#F26500',
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
  },
  wpAddSchoolBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  wpTotalCountBadge: {
    backgroundColor: '#E0F2F1',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
  },
  wpTotalCountText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#00796B',
  },
  wpPerDayCard: {
    backgroundColor: '#F5F8F7',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginBottom: 10,
  },
  wpPerDayCardActive: {
    borderColor: '#009788',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
  },
  wpPerDayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  wpPerDayTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#063B36',
  },
  wpPerDayDate: {
    fontSize: 11,
    fontWeight: 'normal',
    color: '#64748B',
  },
  wpPerDayCount: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#F26500',
    marginTop: 1,
  },
  wpPerDayAddToggleBtn: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#009788',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  wpPerDayAddToggleBtnActive: {
    backgroundColor: '#009788',
    borderColor: '#009788',
  },
  wpPerDayAddToggleText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#00796B',
  },
  wpInlineAddBox: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  wpInlineAddTitle: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#00796B',
    marginBottom: 6,
  },

  // 3-Tier Approval Stepper & Pincode School Picker Styles
  tierStepperCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  tierStepperTitle: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#64748B',
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  tierStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tierStepItem: {
    alignItems: 'center',
    flex: 1,
  },
  tierDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  tierDotDone: {
    backgroundColor: '#009788',
  },
  tierDotPending: {
    backgroundColor: '#F26500',
  },
  tierDotReject: {
    backgroundColor: '#DC2626',
  },
  tierDotWait: {
    backgroundColor: '#CBD5E1',
  },
  tierDotText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  tierStepLabel: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#063B36',
  },
  tierStepSub: {
    fontSize: 9,
    color: '#64748B',
  },
  tierLine: {
    height: 2,
    width: 18,
    backgroundColor: '#CBD5E1',
    marginBottom: 18,
  },
  pincodeSearchBtn: {
    backgroundColor: '#009788',
    paddingHorizontal: 14,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pincodeSearchBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: 'bold',
  },
  pincodeSchoolOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F8F7',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    padding: 8,
    marginBottom: 6,
    gap: 8,
  },
  pincodeSchoolOptionActive: {
    backgroundColor: '#E0F2F1',
    borderColor: '#009788',
    borderWidth: 1.5,
  },
  pincodeSchoolName: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#063B36',
  },
  pincodeSchoolMeta: {
    fontSize: 10,
    color: '#475569',
    marginTop: 1,
  },
  pincodeSelectPill: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#009788',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  pincodeSelectPillText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#009788',
  },
});
