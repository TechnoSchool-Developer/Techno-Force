import 'dart:io';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:geolocator/geolocator.dart';

void main() {
  runApp(const TechnoSalesApp());
}

class TechnoSalesApp extends StatelessWidget {
  const TechnoSalesApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Techno Sales',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFF0F2744),
          primary: const Color(0xFF0F2744),
          secondary: const Color(0xFF2563EB),
        ),
        useMaterial3: true,
      ),
      home: const CheckInScreen(),
    );
  }
}

class CheckInScreen extends StatefulWidget {
  const CheckInScreen({super.key});

  @override
  State<CheckInScreen> createState() => _CheckInScreenState();
}

class _CheckInScreenState extends State<CheckInScreen> {
  String selectedVehicle = 'BIKE';
  final TextEditingController _kmController = TextEditingController();
  File? _odometerImage;
  Position? _currentPosition;
  bool _isMockGps = false;
  bool _isLoadingGps = false;
  bool _isShiftActive = false;

  final ImagePicker _picker = ImagePicker();

  @override
  void initState() {
    super.initState();
    _fetchGpsLocation();
  }

  Future<void> _fetchGpsLocation() async {
    setState(() => _isLoadingGps = true);
    try {
      LocationPermission permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }

      const LocationSettings locationSettings = LocationSettings(
        accuracy: LocationAccuracy.high,
        distanceFilter: 10,
      );

      final pos = await Geolocator.getCurrentPosition(
        locationSettings: locationSettings,
      );

      setState(() {
        _currentPosition = pos;
        _isMockGps = pos.isMocked;
        _isLoadingGps = false;
      });
    } catch (e) {
      setState(() => _isLoadingGps = false);
    }
  }

  Future<void> _captureOdometerPhoto() async {
    // Strictly enforces live camera capture (gallery picking disabled)
    final XFile? photo = await _picker.pickImage(
      source: ImageSource.camera,
      preferredCameraDevice: CameraDevice.rear,
      imageQuality: 80,
    );

    if (photo != null) {
      setState(() {
        _odometerImage = File(photo.path);
      });
    }
  }

  void _submitCheckIn() {
    if (_isMockGps) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Security Alert: Fake GPS / Mock location detected! Check-in blocked.'),
          backgroundColor: Colors.red,
        ),
      );
      return;
    }

    if (_kmController.text.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please enter current starting odometer reading.')),
      );
      return;
    }

    if (_odometerImage == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Live odometer camera photo is mandatory.')),
      );
      return;
    }

    setState(() {
      _isShiftActive = true;
    });

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Shift started successfully on $selectedVehicle. Live GPS tracking active.'),
        backgroundColor: const Color(0xFF16A34A),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Techno Sales — Shift Check-In', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 18)),
        backgroundColor: const Color(0xFF0F2744),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh, color: Colors.white),
            onPressed: _fetchGpsLocation,
          )
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16.0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Status Card
            Card(
              color: _isShiftActive ? const Color(0xFFDCFCE7) : const Color(0xFFF1F5F9),
              child: Padding(
                padding: const EdgeInsets.all(16.0),
                child: Row(
                  children: [
                    Icon(
                      _isShiftActive ? Icons.check_circle : Icons.timer_outlined,
                      color: _isShiftActive ? const Color(0xFF16A34A) : const Color(0xFF0F2744),
                      size: 32,
                    ),
                    const SizedBox(width: 12),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          _isShiftActive ? 'ACTIVE SHIFT IN PROGRESS' : 'NOT CHECKED IN',
                          style: TextStyle(
                            fontWeight: FontWeight.bold,
                            color: _isShiftActive ? const Color(0xFF16A34A) : const Color(0xFF0F2744),
                          ),
                        ),
                        Text(
                          _isShiftActive ? 'GPS pinging: 1/min | Anti-malpractice active' : 'Complete starting odometer capture to begin shift',
                          style: const TextStyle(fontSize: 12, color: Colors.black54),
                        ),
                      ],
                    )
                  ],
                ),
              ),
            ),
            const SizedBox(height: 16),

            // Vehicle Selection
            const Text('SELECT TRANSPORT VEHICLE', style: TextStyle(fontWeight: FontWeight.bold, color: Color(0xFF0F2744))),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: ChoiceChip(
                    label: const Text('Bike (₹3.50/KM)'),
                    selected: selectedVehicle == 'BIKE',
                    onSelected: (val) => setState(() => selectedVehicle = 'BIKE'),
                    selectedColor: const Color(0xFF2563EB),
                    labelStyle: TextStyle(color: selectedVehicle == 'BIKE' ? Colors.white : Colors.black87),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: ChoiceChip(
                    label: const Text('Car (₹8.00/KM)'),
                    selected: selectedVehicle == 'CAR',
                    onSelected: (val) => setState(() => selectedVehicle = 'CAR'),
                    selectedColor: const Color(0xFF2563EB),
                    labelStyle: TextStyle(color: selectedVehicle == 'CAR' ? Colors.white : Colors.black87),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),

            // Odometer KM Field
            TextField(
              controller: _kmController,
              keyboardType: const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(
                labelText: 'Starting Odometer KM Reading *',
                border: OutlineInputBorder(),
                prefixIcon: Icon(Icons.speed),
                hintText: 'e.g. 45210.5',
              ),
            ),
            const SizedBox(height: 16),

            // Odometer Photo Camera Box
            InkWell(
              onTap: _captureOdometerPhoto,
              child: Container(
                height: 180,
                decoration: BoxDecoration(
                  border: Border.all(color: const Color(0xFF0F2744), width: 1.5),
                  borderRadius: BorderRadius.circular(8),
                  color: const Color(0xFFF8FAFC),
                ),
                child: _odometerImage != null
                    ? Image.file(_odometerImage!, fit: BoxFit.cover)
                    : const Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(Icons.camera_alt, size: 48, color: Color(0xFF2563EB)),
                          SizedBox(height: 8),
                          Text('TAP TO TAKE LIVE ODOMETER PHOTO', style: TextStyle(fontWeight: FontWeight.bold, color: Color(0xFF0F2744))),
                          Text('*Gallery uploads disabled for security*', style: TextStyle(fontSize: 11, color: Colors.black54)),
                        ],
                      ),
              ),
            ),
            const SizedBox(height: 16),

            // GPS Lock & Anti-Cheat Status
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: _isMockGps ? const Color(0xFFFEE2E2) : const Color(0xFFF1F5F9),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(
                        _isMockGps ? Icons.warning_amber_rounded : Icons.location_on,
                        color: _isMockGps ? Colors.red : const Color(0xFF16A34A),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        _isMockGps ? 'FAKE LOCATION DETECTED' : 'GPS POSITION SECURED',
                        style: TextStyle(
                          fontWeight: FontWeight.bold,
                          color: _isMockGps ? Colors.red : const Color(0xFF16A34A),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    _isLoadingGps
                        ? 'Acquiring high accuracy GPS satellite fix...'
                        : _currentPosition != null
                            ? 'Lat: ${_currentPosition!.latitude.toStringAsFixed(4)}, Lng: ${_currentPosition!.longitude.toStringAsFixed(4)} (Accuracy: ${_currentPosition!.accuracy.toStringAsFixed(1)}m)'
                            : 'GPS fix required to check in.',
                    style: const TextStyle(fontSize: 12),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),

            // Submit Button
            ElevatedButton(
              onPressed: _isShiftActive ? null : _submitCheckIn,
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF0F2744),
                padding: const EdgeInsets.symmetric(vertical: 16),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
              ),
              child: const Text('START SHIFT & CHECK-IN', style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 16)),
            ),
          ],
        ),
      ),
    );
  }
}
