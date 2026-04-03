var raytraceFS = `
struct Ray {
	vec3 pos;
	vec3 dir;
};

struct Material {
	vec3  k_d;	// diffuse coefficient
	vec3  k_s;	// specular coefficient
	float n;	// specular exponent
};

struct Sphere {
	vec3     center;
	float    radius;
	Material mtl;
};

struct Light {
	vec3 position;
	vec3 intensity;
};

struct HitInfo {
	float    t;
	vec3     position;
	vec3     normal;
	Material mtl;
};

uniform Sphere spheres[ NUM_SPHERES ];
uniform Light  lights [ NUM_LIGHTS  ];
uniform samplerCube envMap;
uniform int bounceLimit;

bool IntersectRay( inout HitInfo hit, Ray ray, bool isShadowRay );


// Shades the given point and returns the computed color.
vec3 Shade( Material mtl, vec3 position, vec3 normal, vec3 view )
{
	vec3 color = 0.05 * mtl.k_d;

	for ( int i=0; i<NUM_LIGHTS; ++i ) {
		Ray ray;
		HitInfo hit;
		
		// float distToLight = length(lights[i].position - position);

		float epsilon = 0.0005;

		ray.pos = position + normal * epsilon;
		ray.dir = normalize(lights[i].position - position);

        if (IntersectRay(hit, ray, true)) {
            break;
        } else {

			vec3 lightColor = lights[i].intensity;

			vec3 normalTransformed = normalize(normal);
			vec3 cameraDirection = normalize(view);
			vec3 lightningDirectionNormalized = normalize(lights[i].position - position);
		
			vec3 h = normalize(lightningDirectionNormalized + cameraDirection);


			vec3 diffuse = mtl.k_d * max(dot(normalTransformed, lightningDirectionNormalized), 0.0);

			vec3 specular = mtl.k_s * pow(max(dot(h, normalTransformed), 0.0), mtl.n);

			color += vec3((lightColor * (diffuse + specular)));
		}
	}
	return color;
}

// Intersects the given ray with all spheres in the scene
// and updates the given HitInfo using the information of the sphere
// that first intersects with the ray.
// Returns true if an intersection is found.
bool IntersectRay( inout HitInfo hit, Ray ray, bool isShadowRay )
{
	hit.t = 1e30;
	bool foundHit = false;
	for ( int i=0; i<NUM_SPHERES; ++i ) {

		Sphere s = spheres[i];

		vec3 pc = ray.pos - s.center;
		float rsquare = s.radius * s.radius;

		float a = dot(ray.dir,ray.dir);
		float b = 2.0 * dot(ray.dir, pc);
		float c = dot(pc,pc) - rsquare;
		float discriminant = (b * b) - (4.0 * a * c);

		if(discriminant >= 0.0){
			float sqrtD = sqrt(discriminant);

    		float t = (-b - sqrtD) / (2.0 * a);

			if(hit.t >= t && t > 0.0005){
				foundHit = true;
				if(isShadowRay){return foundHit;}
				hit.t = t;
                hit.position = ray.pos + t * ray.dir;
                hit.normal = normalize((hit.position - s.center) / s.radius);
                hit.mtl = s.mtl;
			}
		}
	}
	return foundHit;
}

// Given a ray, returns the shaded color where the ray intersects a sphere.
// If the ray does not hit a sphere, returns the environment color.
vec4 RayTracer( Ray ray )
{
	HitInfo hit;
	if ( IntersectRay( hit, ray, false) ) {
		vec3 view = normalize( -ray.dir );
		vec3 clr = Shade( hit.mtl, hit.position, hit.normal, view );
		
		
		// Compute reflections
		vec3 k_s = hit.mtl.k_s;
    	Ray r;
    	HitInfo h;

		float epsilon = 0.0005;

    	r.pos = hit.position + hit.normal * epsilon; // !BIAS!
    	r.dir = normalize(reflect(ray.dir, hit.normal));


		for ( int bounce=0; bounce<MAX_BOUNCES; ++bounce ) {
			if ( bounce >= bounceLimit ) break;
			if ( hit.mtl.k_s.r + hit.mtl.k_s.g + hit.mtl.k_s.b <= 0.0 ) break;
		
			if ( IntersectRay( h, r, false) ) {

				vec3 local = Shade( h.mtl, h.position, h.normal, normalize(r.dir) );
            	clr += k_s * local;

				k_s = k_s * h.mtl.k_s;

				float epsilon = 0.0005;
				r.pos = h.position + h.normal * epsilon; // !BIAS!
            	r.dir = normalize(reflect(r.dir, h.normal));

			} else {
				// The refleciton ray did not intersect with anything,
				// so we are using the environment color
				clr += k_s * textureCube( envMap, r.dir.xzy ).rgb;
				break;	// no more reflections
			}
		}
		return vec4( clr, 1 );	// return the accumulated color, including the reflections
	} else {
		return vec4( textureCube( envMap, ray.dir.xzy ).rgb, 0 );	// return the environment color
	}
}
`;