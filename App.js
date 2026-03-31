import { useEffect, useState } from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import * as SQLite from 'expo-sqlite';
import MapView, { Marker } from 'react-native-maps';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Button, Divider, List, Provider as PaperProvider, Text, TextInput } from 'react-native-paper';

const Stack = createNativeStackNavigator();

async function initDatabase() {
  const db = await SQLite.openDatabaseAsync('places.db');
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS places (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      address TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL
    );
  `);
  return db;
}

async function geocodeAddress(address) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`;
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error('Osoitteen haku epäonnistui.');
  }

  const data = await response.json();

  if (!data.length) {
    throw new Error('Osoitetta ei löytynyt.');
  }

  return {
    lat: Number(data[0].lat),
    lng: Number(data[0].lon),
  };
}

function PlacesScreen({ navigation }) {
  const [address, setAddress] = useState('');
  const [places, setPlaces] = useState([]);
  const [saving, setSaving] = useState(false);

  const loadPlaces = async () => {
    const db = await initDatabase();
    const rows = await db.getAllAsync('SELECT * FROM places ORDER BY id DESC');
    setPlaces(rows);
  };

  useEffect(() => {
    loadPlaces();
  }, []);

  const savePlace = async () => {
    const trimmed = address.trim();

    if (!trimmed) {
      return;
    }

    try {
      setSaving(true);
      const coords = await geocodeAddress(trimmed);
      const db = await initDatabase();

      await db.runAsync('INSERT INTO places (address, lat, lng) VALUES (?, ?, ?)', [
        trimmed,
        coords.lat,
        coords.lng,
      ]);

      setAddress('');
      await loadPlaces();
    } catch (error) {
      Alert.alert('Virhe', error.message || 'Tallennus epäonnistui.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (id) => {
    Alert.alert('Poista osoite', 'Haluatko poistaa osoitteen?', [
      { text: 'Peruuta', style: 'cancel' },
      {
        text: 'Poista',
        style: 'destructive',
        onPress: async () => {
          const db = await initDatabase();
          await db.runAsync('DELETE FROM places WHERE id = ?', [id]);
          await loadPlaces();
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <TextInput
        label="Kirjoita osoite"
        value={address}
        onChangeText={setAddress}
        mode="outlined"
      />

      <Button
        mode="contained"
        onPress={savePlace}
        loading={saving}
        disabled={saving || !address.trim()}
        style={styles.saveButton}
      >
        Tallenna
      </Button>

      <FlatList
        data={places}
        keyExtractor={(item) => String(item.id)}
        ListEmptyComponent={<Text style={styles.emptyText}>Ei tallennettuja osoitteita.</Text>}
        renderItem={({ item }) => (
          <>
            <List.Item
              title={item.address}
              description="Avaa kartalla"
              onPress={() => navigation.navigate('Kartta', { place: item })}
              onLongPress={() => confirmDelete(item.id)}
              right={(props) => <List.Icon {...props} icon="map-marker" />}
            />
            <Divider />
          </>
        )}
      />
    </View>
  );
}

function MapScreen({ route }) {
  const { place } = route.params;
  const region = {
    latitude: place.lat,
    longitude: place.lng,
    latitudeDelta: 0.02,
    longitudeDelta: 0.02,
  };

  return (
    <View style={styles.screen}>
      <Text variant="titleMedium" style={styles.mapTitle}>
        {place.address}
      </Text>

      <MapView style={styles.map} initialRegion={region}>
        <Marker coordinate={{ latitude: place.lat, longitude: place.lng }} title={place.address} />
      </MapView>
    </View>
  );
}

export default function App() {
  return (
    <PaperProvider>
      <NavigationContainer>
        <Stack.Navigator>
          <Stack.Screen name="Osoitteet" component={PlacesScreen} />
          <Stack.Screen name="Kartta" component={MapScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </PaperProvider>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 12,
    backgroundColor: '#fff',
  },
  saveButton: {
    marginTop: 8,
    marginBottom: 8,
  },
  emptyText: {
    marginTop: 12,
    textAlign: 'center',
  },
  mapTitle: {
    marginBottom: 10,
  },
  map: {
    flex: 1,
    borderRadius: 8,
  },
});
